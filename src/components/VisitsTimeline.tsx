import { Card, Group, Text, Table, Tooltip, Box, Badge } from "@mantine/core";
import { Calendar } from "lucide-react";
import { useAppStore } from "../store/useAppStore";

interface Visit {
  display_encounter?: string;
  display_encounter_configno?: string;
  start_date?: string;
  actual_encounter_start_date?: string;
  invoice_date?: string;
  inv_date?: string;
  phy_name?: string;
  appointment_status?: string;
  payer_type?: string;
  payer_pay?: any;
  patient_payable?: any;
}

interface VisitsTimelineProps {
  visits: Visit[];
  currentEncounter?: string;
}

export function VisitsTimeline({ visits, currentEncounter }: VisitsTimelineProps) {
  const primaryColor = useAppStore((state: any) => state.primaryColor);
  const cleanCurrentEnc = (currentEncounter || "").trim().toUpperCase();

  return (
    <Card withBorder radius="md" p="md">
      <Group
        gap="xs"
        mb="xs"
        pb="xs"
        style={{ borderBottom: "1px solid var(--mantine-color-border)" }}
        wrap="wrap"
        align="center"
      >
        <Calendar size={14} color={`var(--mantine-color-${primaryColor}-filled)`} />
        <Text size="xs" fw={800}>
          VISIT HISTORY
        </Text>
        <Badge size="xs" variant="outline" color="gray">
          {visits?.length || 0}
        </Badge>
      </Group>

      {!visits || visits.length === 0 ? (
        <Text size="xs" c="dimmed">
          No historic visits found.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={600}>
          <Table striped highlightOnHover verticalSpacing="xs" fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Encounter</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Enc. Date</Table.Th>
                <Table.Th>Doctor</Table.Th>
                <Table.Th>Payer Type</Table.Th>
                <Table.Th ta="right">Payer</Table.Th>
                <Table.Th ta="right">Patient</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visits.map((visit, index) => {
                const status = visit.appointment_status || "Consulted";
                const isSelfPay = (visit.payer_type || "").trim().toLowerCase() === "self pay";

                const rawVisitEnc =
                  visit.display_encounter ||
                  visit.display_encounter_configno ||
                  "";
                const cleanVisitEnc = rawVisitEnc.trim().toUpperCase();
                const isCurrent = Boolean(
                  cleanCurrentEnc &&
                    cleanVisitEnc &&
                    (cleanVisitEnc === cleanCurrentEnc ||
                      cleanVisitEnc.endsWith(cleanCurrentEnc) ||
                      cleanCurrentEnc.endsWith(cleanVisitEnc))
                );

                const encDate =
                  visit.actual_encounter_start_date || visit.start_date || "";
                const invDate =
                  visit.start_date || visit.invoice_date || visit.inv_date || "";
                const hasDiffDate = Boolean(invDate && encDate && invDate !== encDate);

                return (
                  <Table.Tr
                    key={index}
                    style={{
                      backgroundColor: isCurrent
                        ? `var(--mantine-color-${primaryColor}-light)`
                        : undefined,
                    }}
                  >
                    <Table.Td style={{ whiteSpace: "nowrap" }}>
                      <Text size="xs" fw={isCurrent ? 800 : 400}>
                        {rawVisitEnc || "Encounter"}
                      </Text>
                    </Table.Td>

                    <Table.Td style={{ whiteSpace: "nowrap" }}>
                      <Text size="xs" fw={500} c="dimmed">
                        {status}
                      </Text>
                    </Table.Td>

                    <Table.Td style={{ whiteSpace: "nowrap" }}>
                      {hasDiffDate ? (
                        <Tooltip
                          label={`Invoice Date : ${invDate}`}
                          openDelay={0}
                          closeDelay={0}
                          withinPortal
                          zIndex={3000}
                        >
                          <Text
                            size="xs"
                            fw={700}
                            style={{
                              textDecoration: "underline",
                              cursor: "help",
                            }}
                          >
                            {encDate}
                          </Text>
                        </Tooltip>
                      ) : (
                        <Text size="xs" fw={400}>
                          {encDate || "-"}
                        </Text>
                      )}
                    </Table.Td>

                    <Table.Td
                      maw={120}
                      style={{
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <Text size="xs" fw={500}>
                        {visit.phy_name || "N/A"}
                      </Text>
                    </Table.Td>

                    <Table.Td style={{ whiteSpace: "nowrap" }}>
                      <Text size="xs" fw={isSelfPay ? 700 : 400}>
                        {visit.payer_type || "-"}
                      </Text>
                    </Table.Td>

                    <Table.Td ta="right" style={{ whiteSpace: "nowrap" }}>
                      <Text size="xs" fw={500}>
                        {visit.payer_pay !== undefined &&
                        visit.payer_pay !== null &&
                        visit.payer_pay !== ""
                          ? String(visit.payer_pay)
                          : "-"}
                      </Text>
                    </Table.Td>

                    <Table.Td ta="right" style={{ whiteSpace: "nowrap" }}>
                      <Text size="xs" fw={500}>
                        {visit.patient_payable !== undefined &&
                        visit.patient_payable !== null &&
                        visit.patient_payable !== ""
                          ? String(visit.patient_payable)
                          : "-"}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Card>
  );
}
