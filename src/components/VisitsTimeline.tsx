import { Card, Group, Text, Table, Badge } from "@mantine/core";
import { Calendar } from "lucide-react";

interface Visit {
  display_encounter?: string;
  display_encounter_configno?: string;
  start_date?: string;
  actual_encounter_start_date?: string;
  phy_name?: string;
  appointment_status?: string;
}

interface VisitsTimelineProps {
  visits: Visit[];
}

export function VisitsTimeline({ visits }: VisitsTimelineProps) {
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
        <Calendar size={14} color="orange" />
        <Text size="xs" fw={800}>
          VISIT CONSULTATION TIMELINE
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
        <Table.ScrollContainer minWidth={450}>
          <Table striped highlightOnHover verticalSpacing="xs" fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Encounter</Table.Th>
                <Table.Th>Appt Date</Table.Th>
                <Table.Th>Doctor</Table.Th>
                <Table.Th ta="right">Status</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {visits.map((visit, index) => {
                const status = visit.appointment_status || "Consulted";
                const isFinal = status === "Finalized" || status === "Billed";
                return (
                  <Table.Tr key={index}>
                    <Table.Td fw={600}>
                      {visit.display_encounter ||
                        visit.display_encounter_configno ||
                        "Encounter"}
                    </Table.Td>
                    <Table.Td style={{ whiteSpace: "nowrap" }}>
                      {visit.start_date || visit.actual_encounter_start_date}
                    </Table.Td>
                    <Table.Td
                      maw={120}
                      style={{
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {visit.phy_name || "N/A"}
                    </Table.Td>
                    <Table.Td ta="right">
                      <Badge size="xs" color={isFinal ? "green" : "gray"}>
                        {status}
                      </Badge>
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
