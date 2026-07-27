import ky from "ky";
import dayjs from "dayjs";
import { EhrSettings, DEFAULT_SETTINGS, EHR_ENDPOINTS } from "../config";
export type { EhrSettings };

const REQUEST_TIMEOUT = 30000;
const MAX_RETRIES = 2;

class EhrService {
  private settings: EhrSettings = { ...DEFAULT_SETTINGS };

  constructor() {
    this.loadSettings();
  }

  getSettings(): EhrSettings {
    return { ...this.settings };
  }

  saveSettings(newSettings: Partial<EhrSettings>) {
    this.settings = { ...this.settings, ...newSettings };
    localStorage.setItem(
      "mini_app_ehr_settings",
      JSON.stringify(this.settings),
    );
  }

  private loadSettings() {
    try {
      const stored = localStorage.getItem("mini_app_ehr_settings");
      if (stored) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private serviceEnvelope(body: any): any {
    return {
      body,
      head: {
        reqtime: new Date().toDateString(),
        srvseqno: "",
        reqtype: "POST",
      },
    };
  }

  private getClient() {
    const { hostUrl } = this.settings;
    const cleanHost = hostUrl.replace(/\/$/, "");
    return ky.create({
      prefix: `${cleanHost}/SCMS/web/app.php`,
      timeout: REQUEST_TIMEOUT,
      headers: {
        "Accept-Encoding": "gzip, deflate, br",
        Accept: "application/json, text/plain, */*",
      },
      retry: {
        limit: MAX_RETRIES,
        methods: ["post"],
        statusCodes: [408, 500, 502, 503, 504],
      },
    });
  }

  /**
   * Pre-warms HTTPS Keep-Alive connections on initialization to eliminate TLS handshake delay.
   */
  async warmupConnection(): Promise<void> {
    try {
      const client = this.getClient();
      await client
        .post(EHR_ENDPOINTS.claimRemarks, {
          json: this.serviceEnvelope({ encounterId: 0 }),
          timeout: 3000,
        })
        .json()
        .catch(() => {});
    } catch {
      // Non-blocking silent pre-warm
    }
  }

  private async ehrFetchWithRetry(
    endpoint: string,
    body: any,
    envelopeBuilder?: (body: any) => any,
  ): Promise<any> {
    const client = this.getClient();
    const envelope = envelopeBuilder
      ? envelopeBuilder(body)
      : this.serviceEnvelope(body);

    try {
      return await client.post(endpoint, { json: envelope }).json();
    } catch (err: any) {
      if (err.name === "TimeoutError") {
        throw new Error("Request timeout");
      }
      throw err;
    }
  }

  private extractSuffix(encounterNo: string): string {
    const match = String(encounterNo).match(/(\d+)\s*$/);
    return match ? match[1] : String(encounterNo).trim();
  }

  private extractYear(encounterNo: string): number {
    const match = String(encounterNo).match(/\b(20\d{2})\b/);
    return match ? Number(match[1]) : 0;
  }

  async searchEncounter(encounterNo: string): Promise<any> {
    const { customerId } = this.settings;
    const candidate = encounterNo.toUpperCase().trim();
    const suffix = this.extractSuffix(candidate);
    const year = this.extractYear(candidate);

    const candidates = [candidate];

    let searchFromDate = "";
    let searchToDate = "";
    if (year > 0) {
      searchFromDate = `${year}-01-01`;
      searchToDate = `${year + 1}-01-05`; // Full 1-Year Calendar search
    } else {
      searchFromDate = dayjs().subtract(5, "year").format("YYYY-MM-DD");
      searchToDate = dayjs().add(1, "year").format("YYYY-MM-DD");
    }

    let primarySiteIds = [this.settings.siteId];
    const branchMatch = candidate.match(/^(MK|BJ)/i);
    if (branchMatch) {
      const branch = branchMatch[1].toUpperCase();
      primarySiteIds = branch === "MK" ? [10] : [11, 9];
    }
    const allSiteIds = [10, 11, 9];

    const makeNursingBody = (
      sid: number,
      enc: string,
      from: string,
      to: string,
    ) => ({
      customerid: customerId,
      siteid: sid,
      firstname: "",
      mpi: "",
      date_of_birth: null,
      age: null,
      sex_id: null,
      no_of_rec: 200,
      offset: 0,
      physicianid: null,
      is_nursing: "1",
      appointmentfromdate: from,
      appointmenttodate: to,
      appointment_statudid: null,
      lastname: "",
      pat_mpi2: "",
      specialityId: null,
      emiratesId: null,
      type: 2,
      payerTypeId: null,
      payerId: null,
      visitTypeId: null,
      insuranceType: null,
      groupByApntStatus: 1,
      timeOrderBy: 1,
      displayEncounterConfigno: enc,
      ceedStatusId: null,
    });

    const makeRcmBody = (
      sid: number,
      enc: string,
      from: string,
      to: string,
    ) => ({
      costumerId: customerId,
      customerid: customerId,
      siteId: sid,
      siteid: sid,
      displayEncounterConfigno: enc,
      encId: enc,
      encStartDate: from,
      encEndDate: to,
      appointmentfromdate: from,
      appointmenttodate: to,
      offset: 1,
      no_of_rec: 200,
      isRaQueue: 1,
      patName: "",
      invoiceNo: "",
      paymentReference: "",
      claimIdPayer: "",
      mpi2: "",
    });

    const querySites = async (
      siteIds: number[],
      encCandidates: string[],
      fromDate: string,
      toDate: string,
    ) => {
      // Step 1: Query Primary Channel (Nursing Search - fast & CORS supported)
      const nursingTasks: Promise<{
        siteId: number;
        channel: string;
        rows: any[];
      }>[] = [];

      for (const sid of siteIds) {
        for (const enc of encCandidates) {
          nursingTasks.push(
            this.ehrFetchWithRetry(
              EHR_ENDPOINTS.nursingSearch,
              makeNursingBody(sid, enc, fromDate, toDate),
            )
              .then((res) => ({
                siteId: sid,
                channel: "nursing",
                rows: res?.body?.Data || [],
              }))
              .catch((err) => {
                console.warn(
                  `[EhrService] Nursing search failed site=${sid} enc=${enc}:`,
                  err.message,
                );
                return { siteId: sid, channel: "nursing", rows: [] };
              }),
          );
        }
      }

      const nursingResults = await Promise.all(nursingTasks);
      const matchesMap = new Map<string, any>();

      for (const res of nursingResults) {
        for (const row of res.rows) {
          const encNo = String(
            row.display_encounter_configno ||
              row.encounter_configno ||
              row.encounter_no ||
              row.encounterid ||
              "",
          ).toUpperCase();
          const key = encNo || String(row.apnt_id || Math.random());
          if (!matchesMap.has(key)) {
            row._site_id = res.siteId;
            row.display_encounter_configno =
              row.display_encounter_configno || encNo;
            matchesMap.set(key, row);
          }
        }
      }

      // Return immediately if nursing search found matches (avoids unnecessary CORS-failing RCM calls)
      if (matchesMap.size > 0) {
        return Array.from(matchesMap.values());
      }

      // Step 2: Fallback to Channel 2 (RCM Cases Search) only if nursing search returned 0 matches
      const rcmTasks: Promise<{
        siteId: number;
        channel: string;
        rows: any[];
      }>[] = [];

      for (const sid of siteIds) {
        for (const enc of encCandidates) {
          rcmTasks.push(
            this.ehrFetchWithRetry(
              EHR_ENDPOINTS.rcmCasesSearch,
              makeRcmBody(sid, enc, fromDate, toDate),
            )
              .then((res) => ({
                siteId: sid,
                channel: "rcm",
                rows: res?.body?.Data || [],
              }))
              .catch((err) => {
                console.warn(
                  `[EhrService] RCM case search fallback failed site=${sid} enc=${enc}:`,
                  err.message,
                );
                return { siteId: sid, channel: "rcm", rows: [] };
              }),
          );
        }
      }

      const rcmResults = await Promise.all(rcmTasks);
      for (const res of rcmResults) {
        for (const row of res.rows) {
          const encNo = String(
            row.display_encounter_configno ||
              row.encounter_configno ||
              row.encounter_no ||
              row.encounterid ||
              "",
          ).toUpperCase();
          const key = encNo || String(row.apnt_id || Math.random());
          if (!matchesMap.has(key)) {
            row._site_id = res.siteId;
            row.display_encounter_configno =
              row.display_encounter_configno || encNo;
            matchesMap.set(key, row);
          }
        }
      }

      return Array.from(matchesMap.values());
    };

    let matches = await querySites(
      primarySiteIds,
      candidates,
      searchFromDate,
      searchToDate,
    );

    // Site ID Fallback: Try remaining sites if primary site ID yields 0 matches
    const remainingSites = allSiteIds.filter(
      (sid) => !primarySiteIds.includes(sid),
    );
    if (matches.length === 0 && remainingSites.length > 0) {
      matches = await querySites(
        remainingSites,
        candidates,
        searchFromDate,
        searchToDate,
      );
    }

    // Previous Year Fallback
    let targetEncounter = candidate;
    if (matches.length === 0 && year > 0) {
      const prevYear = year - 1;
      const prevFromDate = `${prevYear}-01-01`;
      const prevToDate = `${prevYear + 1}-01-05`;
      const substitutedCandidates = candidates.map((c) =>
        c.replace(new RegExp(`/${year}/`, "i"), `/${prevYear}/`),
      );
      targetEncounter = candidate.replace(
        new RegExp(`/${year}/`, "i"),
        `/${prevYear}/`,
      );
      targetEncounter = candidate.replace(
        new RegExp(`/${year}/`, "i"),
        `/${prevYear}/`,
      );

      matches = await querySites(
        allSiteIds,
        substitutedCandidates,
        prevFromDate,
        prevToDate,
      );
    }

    if (matches.length === 0) {
      throw new Error(`No encounters matching "${encounterNo}" found`);
    }

    const selected =
      matches.find((row: any) => {
        const confNo = String(
          row.display_encounter_configno ||
            row.encounter_configno ||
            row.encounter_no ||
            "",
        ).toUpperCase();
        return (
          confNo === targetEncounter ||
          confNo === candidate ||
          confNo.endsWith(suffix) ||
          targetEncounter.endsWith(confNo)
        );
      }) || matches[0];

    const targetSiteId = selected._site_id || primarySiteIds[0];
    selected._site_id = targetSiteId;
    return { selected, matches };
  }

  private parseEncounterDate(row: any): Date {
    const raw =
      row.apnt_time ||
      row.apnt_st_time ||
      row.app_date_time ||
      row.enc_date ||
      row.start_date;
    if (raw) {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) return d;
    }
    const rawArrived = row.arrived_on || row.arrived_date;
    if (rawArrived) {
      const match = String(rawArrived).match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
      if (match) {
        const d = new Date(`${match[3]}-${match[2]}-${match[1]}`);
        if (!isNaN(d.getTime())) return d;
      }
    }
    return new Date();
  }

  /**
   * Phase 1: Fast Encounter Bundle Hydration (~180ms).
   * Loads all JSON sub-queries concurrently without waiting for the heavy HTML summary preview.
   */
  async loadFastEncounterBundle(selectedRow: any): Promise<any> {
    const patientId = Number(selectedRow.patient_id);
    const encounterId = Number(selectedRow.encounterid);
    const siteId = Number(
      selectedRow._site_id || selectedRow.siteid || this.settings.siteId,
    );
    const { hostUrl } = this.settings;

    const encDate = this.parseEncounterDate(selectedRow);
    const fromDate = dayjs(encDate).subtract(24, "month").format("YYYY-MM-DD");
    const toDate = dayjs().format("YYYY-MM-DD");

    const [
      attachmentsRes,
      visitRes,
      diseaseRes,
      activityRes,
      historyRes,
      insuranceRes,
      claimRemarksRes,
      resubmissionFilesRes,
      resubmissionReasonsRes,
    ] = await Promise.all([
      this.ehrFetchWithRetry(EHR_ENDPOINTS.uploadedImages, {
        type: 4,
        reportFromDate: fromDate,
        reportToDate: toDate,
        encounterId,
        chargeMasterType: null,
      }).catch((err) => {
        console.error("[EhrService] uploadedImages error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.allEncounters, {
        patientId,
        siteId,
        fromDate,
        toDate,
      }).catch((err) => {
        console.error("[EhrService] allEncounters error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(
        EHR_ENDPOINTS.diseaseget,
        { encId: encounterId, userId: 0 },
        (b) => ({
          header: { userId: 0, roleId: 2 },
          body: b,
        }),
      ).catch((err) => {
        console.error("[EhrService] diseaseget error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.authorizationDetails, {
        encounterId,
        siteId,
        patientId,
        schemaId: 4,
        isWriteOff: null,
        isClaimTopupTab: 0,
      }).catch((err) => {
        console.error("[EhrService] authorizationDetails error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.remittanceHistory, {
        isHistoric: 1,
        siteId,
        idPayer: null,
        encounterId,
        fileId: null,
        isTopupEnc: 0,
      }).catch((err) => {
        console.error("[EhrService] remittanceHistory error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.insuranceDetails, {
        patientId,
        apntId: null,
        siteId,
        customerId: this.settings.customerId,
        encounterId,
        isDiscard: 0,
        hasTopUpCard: 0,
        primaryInsPolicyId: null,
      }).catch((err) => {
        console.error("[EhrService] insuranceDetails error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.claimRemarks, { encounterId }).catch(
        (err) => {
          console.error("[EhrService] claimRemarks error:", err);
          return null;
        },
      ),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.resubmissionFiles, {
        siteId,
        encounterId,
      }).catch((err) => {
        console.error("[EhrService] resubmissionFiles error:", err);
        return null;
      }),

      this.ehrFetchWithRetry(EHR_ENDPOINTS.resubmissionReasons, {
        encounterId,
        patientId,
        schemaId: 2,
        isTopUpCard: 0,
      }).catch((err) => {
        console.error("[EhrService] resubmissionReasons error:", err);
        return null;
      }),
    ]);

    return this.buildBundleFromResponses(selectedRow, null, {
      attachmentsRes,
      visitRes,
      diseaseRes,
      activityRes,
      historyRes,
      insuranceRes,
      claimRemarksRes,
      resubmissionFilesRes,
      resubmissionReasonsRes,
    });
  }

  /**
   * Phase 2: Asynchronous Clinical Summary Fetch (~1,300ms).
   */
  async loadSummaryPreview(selectedRow: any): Promise<string> {
    const patientId = Number(selectedRow.patient_id);
    const encounterId = Number(selectedRow.encounterid);
    const siteId = Number(
      selectedRow._site_id || selectedRow.siteid || this.settings.siteId,
    );
    const { userId } = this.settings;

    try {
      const summaryRes = await this.ehrFetchWithRetry(
        EHR_ENDPOINTS.summaryPreview,
        {
          patientId,
          encounterId,
          createdBy: userId,
          siteId,
        },
      );
      return (
        summaryRes?.body?.Data?.[0]?.print_summary ||
        '<div style="padding:16px;">Clinical summary not found.</div>'
      );
    } catch (err: any) {
      console.error("[EhrService] summaryPreview error:", err);
      return '<div style="padding:16px;">Error loading clinical summary.</div>';
    }
  }

  private buildBundleFromResponses(
    selectedRow: any,
    summaryRes: any,
    otherResponses: any,
  ): any {
    const {
      attachmentsRes,
      visitRes,
      diseaseRes,
      activityRes,
      historyRes,
      insuranceRes,
      claimRemarksRes,
      resubmissionFilesRes,
      resubmissionReasonsRes,
    } = otherResponses;

    const insuranceItems = insuranceRes?.body?.Data || [];
    let matchedIns: any = null;
    if (Array.isArray(activityRes?.body?.Data)) {
      for (const row of activityRes.body.Data) {
        const val =
          row.patient_insurance_tpa_policy_id ||
          row.patientInsuranceTpaPolicyId;
        if (val) {
          matchedIns = insuranceItems.find(
            (i: any) =>
              Number(i.patient_insurance_tpa_policy_id) === Number(val),
          );
          if (matchedIns) break;
        }
      }
    }
    if (!matchedIns && selectedRow.insurance_policy_id) {
      const target = String(selectedRow.insurance_policy_id)
        .replace(/[^a-zA-Z0-9]/g, "")
        .toLowerCase();
      if (target) {
        matchedIns = insuranceItems.find((i: any) => {
          const p1 = String(i.tpa_policy_id || "")
            .replace(/[^a-zA-Z0-9]/g, "")
            .toLowerCase();
          const p2 = String(i.insurance_policy_id || "")
            .replace(/[^a-zA-Z0-9]/g, "")
            .toLowerCase();
          return (p1 && p1 === target) || (p2 && p2 === target);
        });
      }
    }
    if (!matchedIns) {
      matchedIns = insuranceItems.find(
        (i: any) => i.is_current === 1 || i.is_current_insurence === 1,
      );
    }
    if (!matchedIns && selectedRow.rate_card_id) {
      matchedIns = insuranceItems.find(
        (i: any) => Number(i.rate_card_id) === Number(selectedRow.rate_card_id),
      );
    }
    if (!matchedIns && insuranceItems.length > 0) {
      matchedIns = insuranceItems[0];
    }

    if (matchedIns) {
      const cardNo =
        matchedIns.insurance_policy_id ||
        matchedIns.tpa_policy_id ||
        matchedIns.payer_code ||
        matchedIns.card_no ||
        matchedIns.submitted_member_id;
      const networkName =
        matchedIns.ins_plan ||
        matchedIns.ins_plan_code ||
        matchedIns.rate_card_name ||
        matchedIns.network_name;
      const receiverName =
        matchedIns.tpa_company_name ||
        matchedIns.tpa_name ||
        matchedIns.receiver_name;
      const payerName =
        matchedIns.insurance_company_name ||
        matchedIns.insurance_name ||
        matchedIns.payer_name;

      if (cardNo) {
        selectedRow.card_no = cardNo;
        selectedRow.insurance_policy_id = cardNo;
      }
      if (networkName) selectedRow.network_name = networkName;
      if (receiverName) selectedRow.receiver_name = receiverName;
      if (payerName) selectedRow.payer_name = payerName;
    }

    const summaryHtml = summaryRes
      ? summaryRes?.body?.Data?.[0]?.print_summary ||
        '<div style="padding:16px;">Clinical summary not found.</div>'
      : null;

    const rawDiags = diseaseRes?.body?.Data || [];
    const diagnoses = rawDiags.map((d: any) => ({
      code: d.icd_code || "",
      desc: d.description || d.desc_name || "",
      type:
        d.is_primary === "Yes" ||
        Number(d.proc_is_primary) === 1 ||
        Number(d.is_primary) === 1
          ? "Primary"
          : "Secondary",
    }));

    const rawActivities = activityRes?.body?.Data || [];
    const rawHistory = historyRes?.body?.Data || [];
    const rawRemarks = claimRemarksRes?.body?.Data || [];
    const rawResubFiles = resubmissionFilesRes?.body?.Data || [];
    const rawResubReasons = resubmissionReasonsRes?.body?.Data || [];
    const rawVisits = visitRes?.body?.Data || [];
    const rawAttachments = attachmentsRes?.body?.Data || [];
    const { hostUrl } = this.settings;
    const cleanHost = hostUrl.replace(/\/$/, "");
    const encounterId = Number(selectedRow.encounterid);
    const attachments = rawAttachments.map((item: any) => {
      const attId = Number(item.attachment_id);
      return {
        reportedDate: item.reported_date || item.created_on || "-",
        name: item.file_name || `attachment-${attId}.pdf`,
        category: item.charge_master_type || "Lab",
        downloadUrl: `${cleanHost}/SCMS/web/app.php/lab/0/batch/null/type/4/encounter/${encounterId}/result/0/attachment/${attId}/download`,
      };
    });

    return {
      selected: selectedRow,
      summaryHtml,
      diagnoses,
      activities: rawActivities,
      remittanceHistory: rawHistory,
      remarks: rawRemarks,
      resubmissionFiles: rawResubFiles,
      resubmissionReasons: rawResubReasons,
      visits: rawVisits,
      attachments,
    };
  }

  async loadEncounterBundle(selectedRow: any): Promise<any> {
    const [fastBundle, summaryHtml] = await Promise.all([
      this.loadFastEncounterBundle(selectedRow),
      this.loadSummaryPreview(selectedRow),
    ]);
    fastBundle.summaryHtml = summaryHtml;
    return fastBundle;
  }

  getSummaryPdfUrl(selectedRow: any): string {
    const { hostUrl, userId } = this.settings;
    const cleanHost = hostUrl.replace(/\/$/, "");
    const patientId = Number(selectedRow.patient_id);
    const encounterId = Number(selectedRow.encounterid);
    const siteId = Number(
      selectedRow._site_id ||
        selectedRow.site_id ||
        selectedRow.siteid ||
        this.settings.siteId,
    );

    return `${cleanHost}/SCMS/web/app.php/${EHR_ENDPOINTS.pdfSummaryPath(patientId, siteId, encounterId, userId)}`;
  }

  async getPdfBlobUrl(selectedRow: any): Promise<string> {
    const { hostUrl, userId } = this.settings;
    const cleanHost = hostUrl.replace(/\/$/, "");
    const patientId = Number(selectedRow.patient_id);
    const encounterId = Number(selectedRow.encounterid);
    const siteId = Number(
      selectedRow._site_id || selectedRow.siteid || this.settings.siteId,
    );

    const targetUrl = `${cleanHost}/SCMS/web/app.php/${EHR_ENDPOINTS.pdfSummaryPath(patientId, siteId, encounterId, userId)}`;

    const response = await ky.get(targetUrl, { timeout: REQUEST_TIMEOUT });
    if (!response.ok) throw new Error(`PDF fetch failed: ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    const blob = new Blob([arrayBuffer], { type: "application/pdf" });
    return URL.createObjectURL(blob);
  }

  async fetchVisits(
    selectedRow: any,
    fromDate: string,
    toDate: string,
  ): Promise<any[]> {
    if (!selectedRow) return [];
    const patientId = Number(selectedRow.patient_id);
    const siteId = Number(
      selectedRow._site_id ||
        selectedRow.site_id ||
        selectedRow.siteid ||
        this.settings.siteId,
    );
    const visitRes = await this.ehrFetchWithRetry(EHR_ENDPOINTS.allEncounters, {
      patientId,
      siteId,
      fromDate,
      toDate,
    }).catch((err) => {
      console.error("[EhrService] fetchVisits error:", err);
      return null;
    });
    return visitRes?.body?.Data || [];
  }

  async fetchAttachments(
    selectedRow: any,
    fromDate: string,
    toDate: string,
  ): Promise<any[]> {
    if (!selectedRow) return [];
    const encounterId = Number(selectedRow.encounterid);
    const { hostUrl } = this.settings;
    const cleanHost = hostUrl.replace(/\/$/, "");

    const attachmentsRes = await this.ehrFetchWithRetry(
      EHR_ENDPOINTS.uploadedImages,
      {
        type: 4,
        reportFromDate: fromDate,
        reportToDate: toDate,
        encounterId,
        chargeMasterType: null,
      },
    ).catch((err) => {
      console.error("[EhrService] fetchAttachments error:", err);
      return null;
    });

    const rawAttachments = attachmentsRes?.body?.Data || [];
    return rawAttachments.map((item: any) => {
      const attId = Number(item.attachment_id);
      return {
        reportedDate: item.reported_date || item.created_on || "-",
        name: item.file_name || `attachment-${attId}.pdf`,
        category: item.charge_master_type || "Lab",
        downloadUrl: `${cleanHost}/SCMS/web/app.php/lab/0/batch/null/type/4/encounter/${encounterId}/result/0/attachment/${attId}/download`,
      };
    });
  }
}

export const ehrService = new EhrService();
