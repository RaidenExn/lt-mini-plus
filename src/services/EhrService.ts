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
      prefixUrl: `${cleanHost}/SCMS/web/app.php`,
      timeout: REQUEST_TIMEOUT,
      retry: {
        limit: MAX_RETRIES,
        methods: ["post"],
        statusCodes: [408, 500, 502, 503, 504],
      },
    });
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

    let searchFromDate = "";
    let searchToDate = "";
    if (year > 0) {
      searchFromDate = `${year}-01-01`;
      searchToDate = `${year + 1}-01-05`; // Full 1-Year Calendar search (370 days max)
    } else {
      searchFromDate = dayjs().subtract(5, "year").format("YYYY-MM-DD");
      searchToDate = dayjs().add(1, "year").format("YYYY-MM-DD");
    }

    let targetSiteId = this.settings.siteId;
    const branchMatch = candidate.match(/^(MK|BJ)/i);
    if (branchMatch) {
      targetSiteId = branchMatch[1].toUpperCase() === "MK" ? 10 : 11;
    }

    const makeBody = (sid: number, enc: string = candidate, from: string = searchFromDate, to: string = searchToDate) => ({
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

    console.log(
      `[EhrService] Querying site ${targetSiteId} for "${candidate}" (${searchFromDate} to ${searchToDate})`,
    );
    let result = await this.ehrFetchWithRetry(
      EHR_ENDPOINTS.nursingSearch,
      makeBody(targetSiteId),
    );
    let matches = result?.body?.Data || [];

    if (matches.length === 0 && (targetSiteId === 10 || targetSiteId === 11)) {
      const fallbackSiteId = targetSiteId === 11 ? 10 : 11;
      console.log(
        `[EhrService] Zero matches, fallback to site ${fallbackSiteId}`,
      );
      try {
        result = await this.ehrFetchWithRetry(
          EHR_ENDPOINTS.nursingSearch,
          makeBody(fallbackSiteId),
        );
        const fallbackMatches = result?.body?.Data || [];
        if (fallbackMatches.length > 0) {
          matches = fallbackMatches;
          targetSiteId = fallbackSiteId;
          console.log(
            `[EhrService] Found matches on fallback site ${fallbackSiteId}`,
          );
        }
      } catch (err: any) {
        console.warn("[EhrService] Fallback search failed:", err.message);
      }
    }

    let targetEncounter = candidate;
    if (matches.length === 0 && year > 0) {
      const prevYear = year - 1;
      const prevFromDate = `${prevYear}-01-01`;
      const prevToDate = `${prevYear + 1}-01-05`;
      const substitutedEncounter = candidate.replace(new RegExp(`/${year}/`, "i"), `/${prevYear}/`);

      console.log(
        `[EhrService] [Previous Year Fallback] Zero matches for ${candidate}. Swapping year and querying ${substitutedEncounter} in [${prevFromDate} to ${prevToDate}]...`,
      );

      try {
        result = await this.ehrFetchWithRetry(
          EHR_ENDPOINTS.nursingSearch,
          makeBody(targetSiteId, substitutedEncounter, prevFromDate, prevToDate),
        );
        let fallbackMatches = result?.body?.Data || [];
        if (fallbackMatches.length > 0) {
          matches = fallbackMatches;
          targetEncounter = substitutedEncounter;
          console.log(
            `[EhrService] Found matches for substituted encounter: ${substitutedEncounter}`,
          );
        } else if (targetSiteId === 10 || targetSiteId === 11) {
          const fallbackSiteId = targetSiteId === 11 ? 10 : 11;
          console.log(
            `[EhrService] Substituted year fallback zero matches on primary site. Retrying on fallback site ${fallbackSiteId}...`,
          );
          result = await this.ehrFetchWithRetry(
            EHR_ENDPOINTS.nursingSearch,
            makeBody(fallbackSiteId, substitutedEncounter, prevFromDate, prevToDate),
          );
          const fallbackMatchesAlt = result?.body?.Data || [];
          if (fallbackMatchesAlt.length > 0) {
            matches = fallbackMatchesAlt;
            targetEncounter = substitutedEncounter;
            targetSiteId = fallbackSiteId;
            console.log(
              `[EhrService] Found matches for substituted encounter on fallback site ${fallbackSiteId}`,
            );
          }
        }
      } catch (err: any) {
        console.warn("[EhrService] Previous year fallback failed:", err.message);
      }
    }

    if (matches.length === 0) {
      throw new Error(`No encounters matching "${encounterNo}" found`);
    }

    const selected =
      matches.find((row: any) => {
        const confNo = String(
          row.display_encounter_configno || "",
        ).toUpperCase();
        return (
          confNo === targetEncounter ||
          confNo.endsWith(suffix) ||
          targetEncounter.endsWith(confNo)
        );
      }) || matches[0];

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

  async loadEncounterBundle(selectedRow: any): Promise<any> {
    const patientId = Number(selectedRow.patient_id);
    const encounterId = Number(selectedRow.encounterid);
    const siteId = Number(
      selectedRow._site_id || selectedRow.siteid || this.settings.siteId,
    );
    const { userId, hostUrl } = this.settings;
    const cleanHost = hostUrl.replace(/\/$/, "");

    const encDate = this.parseEncounterDate(selectedRow);
    const fromDate = dayjs(encDate).subtract(24, "month").format("YYYY-MM-DD");
    const toDate = dayjs().format("YYYY-MM-DD");

    const [
      summaryRes,
      attachmentsRes,
      visitRes,
      diseaseRes,
      activityRes,
      historyRes,
    ] = await Promise.all([
      this.ehrFetchWithRetry(EHR_ENDPOINTS.summaryPreview, {
        patientId,
        encounterId,
        createdBy: userId,
        siteId,
      }).catch((err) => {
        console.error("[EhrService] summaryPreview error:", err);
        return { error: true, message: err.message };
      }),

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
        (b) => ({ header: { userId: 0, roleId: 2 }, body: b }),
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
    ]);

    const summaryHtml =
      summaryRes?.body?.Data?.[0]?.print_summary ||
      '<div style="padding:16px;">Clinical summary not found.</div>';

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

    const rawAttachments = attachmentsRes?.body?.Data || [];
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
      attachments,
      visits: visitRes?.body?.Data || [],
      activities: activityRes?.body?.Data || [],
      remittanceHistory: historyRes?.body?.Data || [],
    };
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
}

export const ehrService = new EhrService();
