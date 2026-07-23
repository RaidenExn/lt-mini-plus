import { useMemo } from "react";
import {
  Table,
  Text,
  Card,
  Group,
  Tooltip,
} from "@mantine/core";
import { Zap } from "lucide-react";
import { derivePriorAuthCode } from "../utils/rcmHelpers";

export interface ActivityItem {
  code?: string;
  activity_code?: string;
  order_name?: string;
  activity_name?: string;
  order_type_desc?: string;
  activity_type?: string;

  // Claim fields
  claim_quantity?: number | string;
  claim_qty?: number | string;
  quantity?: number | string;
  claim_patient_pay?: number | string;
  claim_payer_pay?: number | string;
  claim_net_payable?: number | string;
  claim_net_pay?: number | string;
  gross_amount?: number | string;

  // RA fields
  ra_qty?: number | string;
  ra_pat_payable?: number | string;
  ra_patient_share?: number | string;
  ra_payer_payable?: number | string;
  ra_payer_share?: number | string;
  total_ra_amount?: number | string;
  ra_net_payable?: number | string;
  total_rej_amount?: number | string;
  rej_amount?: number | string;

  derived_ra_status?: string;
  activity_status?: string;
  status?: string;
  claim_status?: string;
  claim_denial_code?: string;
  claim_denial_desc?: string;
  refusal_for_auth_reason?: string;
  comments?: string;
  payer_auth_id?: string;
  claimAuthNumber?: string;
  auth_number?: string;
  [key: string]: any;
}

interface ActivitiesTableProps {
  activities?: ActivityItem[];
}

const num = (val: any): number => {
  const parsed = parseFloat(val);
  return isNaN(parsed) ? 0 : parsed;
};

const mapRaStatus = (row: ActivityItem): string => {
  if (!row) return "Billed";

  if (row.derived_ra_status) {
    const s = String(row.derived_ra_status).trim();
    if (s.toLowerCase() === "full remittance") return "Full RA";
    if (s.toLowerCase() === "partial remittance") return "Partial RA";
    return s;
  }

  const claimGross = num(row.claim_net_payable || row.claim_net_pay || row.gross_amount);
  const claimPatient = num(row.claim_patient_pay);
  const claimPayer = num(row.claim_payer_pay || Math.max(0, claimGross - claimPatient));

  const raGross = num(row.total_ra_amount || row.ra_net_payable);
  const raPatient = num(row.ra_pat_payable || row.ra_patient_share);
  const raPayer = num(row.ra_payer_payable || row.ra_payer_share || Math.max(0, raGross - raPatient));

  const hasExplicitRa =
    !!row._has_ra ||
    !!row.ra_id_payer ||
    !!row.payment_ref ||
    raPayer > 0 ||
    raPayer < 0 ||
    ((row.claim_denial_code || "").trim() !== "" && (row.claim_denial_desc || "").trim() !== "");

  if (hasExplicitRa) {
    if (raPayer < 0) return "Recovery";
    if (claimPayer > 0 && raPayer > claimPayer) return "RA Error";
    if (claimPayer > 0 && raPayer > 0 && raPayer === claimPayer) return "Full RA";
    if (claimPayer > 0 && raPayer > 0 && raPayer < claimPayer) return "Partial RA";
    if (claimPayer > 0 && raPayer === 0) return "Denied";
    if (raPayer > 0 && claimPayer <= 0) return "RA Error";

    const isDenied = (row.claim_denial_code || "").trim() !== "" || num(row.claim_auth_status) === 2;
    if (isDenied) return "Denied";

    return row.status || "Remitted";
  }

  const isSubmitted =
    !!row._has_submission ||
    Number(row.claim_resubmission_count || 0) > 0 ||
    !!row.submitted_date ||
    !!row.resubmission_date ||
    /subm/i.test(String(row.status || ""));

  if (isSubmitted) return "Submitted";

  return "Billed";
};

export function ActivitiesTable({ activities = [] }: ActivitiesTableProps) {
  const totals = useMemo(() => {
    return activities.reduce(
      (acc, act) => {
        const claimGross = num(act.claim_net_payable || act.claim_net_pay || act.gross_amount);
        const claimPatient = num(act.claim_patient_pay);
        const claimPayer = num(act.claim_payer_pay || Math.max(0, claimGross - claimPatient));

        const raGross = num(act.total_ra_amount || act.ra_net_payable);
        const raPatient = num(act.ra_pat_payable || act.ra_patient_share);
        const raPayer = num(act.ra_payer_payable || act.ra_payer_share || Math.max(0, raGross - raPatient));

        const rejAmt = num(act.total_rej_amount || act.rej_amount || Math.max(0, claimGross - raGross));

        acc.claimGross += claimGross;
        acc.claimPatient += claimPatient;
        acc.claimPayer += claimPayer;

        acc.raGross += raGross;
        acc.raPatient += raPatient;
        acc.raPayer += raPayer;

        acc.rejected += rejAmt;
        return acc;
      },
      {
        claimGross: 0,
        claimPatient: 0,
        claimPayer: 0,
        raGross: 0,
        raPatient: 0,
        raPayer: 0,
        rejected: 0,
      }
    );
  }, [activities]);

  if (!activities || activities.length === 0) {
    return (
      <Card withBorder radius="md" p="md">
        <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
          <Zap size={14} color="orange" />
          <Text size="xs" fw={800}>
            CLINICAL ACTIVITIES
          </Text>
        </Group>
        <Text size="xs" c="dimmed">
          No Clinical Activities recorded.
        </Text>
      </Card>
    );
  }

  return (
    <Card withBorder radius="md" p="sm">
      <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
        <Zap size={14} color="orange" />
        <Text size="xs" fw={800}>
          CLINICAL ACTIVITIES ({activities.length})
        </Text>
      </Group>

      <Table.ScrollContainer minWidth={900}>
        <Table verticalSpacing="xs" highlightOnHover fz="xs" withColumnBorders>
          <Table.Thead>
            <Table.Tr>
              <Table.Th rowSpan={2} style={{ verticalAlign: "middle" }}>Code</Table.Th>
              <Table.Th rowSpan={2} style={{ verticalAlign: "middle" }}>Description</Table.Th>
              <Table.Th colSpan={4} ta="center" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
                As Per Claim
              </Table.Th>
              <Table.Th colSpan={4} ta="center" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
                As Per RA
              </Table.Th>
              <Table.Th rowSpan={2} ta="right" style={{ verticalAlign: "middle" }}>Rej Amt</Table.Th>
              <Table.Th rowSpan={2} style={{ verticalAlign: "middle" }}>Act. Status</Table.Th>
              <Table.Th rowSpan={2} style={{ verticalAlign: "middle" }}>RA Status</Table.Th>
              <Table.Th rowSpan={2} style={{ verticalAlign: "middle" }}>Prior Auth</Table.Th>
              <Table.Th rowSpan={2} style={{ verticalAlign: "middle" }}>Denial</Table.Th>
            </Table.Tr>
            <Table.Tr>
              <Table.Th ta="right">Qty</Table.Th>
              <Table.Th ta="right">Patient</Table.Th>
              <Table.Th ta="right">Payer</Table.Th>
              <Table.Th ta="right">Gross</Table.Th>
              <Table.Th ta="right">Qty</Table.Th>
              <Table.Th ta="right">Patient</Table.Th>
              <Table.Th ta="right">Payer</Table.Th>
              <Table.Th ta="right">Gross</Table.Th>
            </Table.Tr>
          </Table.Thead>

          <Table.Tbody>
            {activities.map((act, idx) => {
              const cpt = act.code || act.activity_code || "-";
              const desc = act.order_name || act.activity_name || "-";
              const type = act.order_type_desc || act.activity_type || "Service";

              const claimQty = act.claim_quantity || act.claim_qty || act.quantity || 1;
              const claimGross = num(act.claim_net_payable || act.claim_net_pay || act.gross_amount);
              const claimPatient = num(act.claim_patient_pay);
              const claimPayer = num(act.claim_payer_pay || Math.max(0, claimGross - claimPatient));

              const raQty = act.ra_qty || claimQty;
              const raGross = num(act.total_ra_amount || act.ra_net_payable);
              const raPatient = num(act.ra_pat_payable || act.ra_patient_share);
              const raPayer = num(act.ra_payer_payable || act.ra_payer_share || Math.max(0, raGross - raPatient));

              const rejAmt = num(act.total_rej_amount || act.rej_amount || Math.max(0, claimGross - raGross));

              const actStatus = act.activity_status || act.status || "Completed";
              const raStatus = mapRaStatus(act);
              const authNo = derivePriorAuthCode(act) || "-";
              const denialCode = act.claim_denial_code || "";
              const remarks = act.refusal_for_auth_reason || act.claim_denial_desc || act.comments || "";

              return (
                <Table.Tr key={cpt + idx}>
                  <Table.Td>
                    <Tooltip label={type} position="top" withArrow openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                      <Text size="xs" fw={600} style={{ cursor: "default" }}>
                        {cpt}
                      </Text>
                    </Tooltip>
                  </Table.Td>

                  <Table.Td style={{ maxWidth: 220 }}>
                    <Tooltip label={desc} position="top" withArrow disabled={desc.length <= 30} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                      <Text size="xs" fw={600} truncate>
                        {desc}
                      </Text>
                    </Tooltip>
                  </Table.Td>

                  {/* As Per Claim */}
                  <Table.Td ta="right">{claimQty}</Table.Td>
                  <Table.Td ta="right">{claimPatient.toFixed(2)}</Table.Td>
                  <Table.Td ta="right">{claimPayer.toFixed(2)}</Table.Td>
                  <Table.Td ta="right">{claimGross.toFixed(2)}</Table.Td>

                  {/* As Per RA */}
                  <Table.Td ta="right">{raQty}</Table.Td>
                  <Table.Td ta="right">{raPatient.toFixed(2)}</Table.Td>
                  <Table.Td ta="right">{raPayer.toFixed(2)}</Table.Td>
                  <Table.Td ta="right">{raGross.toFixed(2)}</Table.Td>

                  {/* Rej Amt */}
                  <Table.Td ta="right">
                    <Text size="xs" c={rejAmt > 0 ? "red" : undefined} fw={rejAmt > 0 ? 700 : undefined}>
                      {rejAmt.toFixed(2)}
                    </Text>
                  </Table.Td>

                  <Table.Td>
                    <Text size="xs">{actStatus}</Text>
                  </Table.Td>

                  <Table.Td>
                    <Text size="xs">{raStatus}</Text>
                  </Table.Td>

                  <Table.Td>
                    <Text size="xs">{authNo}</Text>
                  </Table.Td>

                  <Table.Td>
                    {denialCode ? (
                      <Tooltip label={remarks ? `[${denialCode}] ${remarks}` : denialCode} position="top" withArrow openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                        <Text size="xs" style={{ cursor: "default" }}>
                          {denialCode}
                        </Text>
                      </Tooltip>
                    ) : (
                      "-"
                    )}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>

          <Table.Tfoot>
            <Table.Tr style={{ fontWeight: 800, borderTop: "2px solid var(--mantine-color-border)" }}>
              <Table.Td colSpan={2}>
                <Text size="xs" fw={800}>TOTALS</Text>
              </Table.Td>

              {/* As Per Claim Totals */}
              <Table.Td ta="right">-</Table.Td>
              <Table.Td ta="right">{totals.claimPatient.toFixed(2)}</Table.Td>
              <Table.Td ta="right">{totals.claimPayer.toFixed(2)}</Table.Td>
              <Table.Td ta="right">{totals.claimGross.toFixed(2)}</Table.Td>

              {/* As Per RA Totals */}
              <Table.Td ta="right">-</Table.Td>
              <Table.Td ta="right">{totals.raPatient.toFixed(2)}</Table.Td>
              <Table.Td ta="right">{totals.raPayer.toFixed(2)}</Table.Td>
              <Table.Td ta="right">{totals.raGross.toFixed(2)}</Table.Td>

              {/* Rej Amt Total */}
              <Table.Td ta="right">
                <Text size="xs" c={totals.rejected > 0 ? "red" : undefined} fw={totals.rejected > 0 ? 800 : undefined}>
                  {totals.rejected.toFixed(2)}
                </Text>
              </Table.Td>

              <Table.Td colSpan={4} />
            </Table.Tr>
          </Table.Tfoot>
        </Table>
      </Table.ScrollContainer>
    </Card>
  );
}
