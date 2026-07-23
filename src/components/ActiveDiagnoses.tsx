import { Card, Group, Text, Table, Badge } from "@mantine/core";
import { Activity } from "lucide-react";

interface Diagnosis {
  code: string;
  desc: string;
  type: "Primary" | "Secondary";
}

interface ActiveDiagnosesProps {
  diagnoses: Diagnosis[];
}

export function ActiveDiagnoses({ diagnoses }: ActiveDiagnosesProps) {
  return (
    <Card withBorder radius="md" p="md">
      <Group
        gap="xs"
        mb="xs"
        pb="xs"
        style={{ borderBottom: "1px solid var(--mantine-color-border)" }}
      >
        <Activity size={14} color="orange" />
        <Text size="xs" fw={800}>
          ACTIVE DIAGNOSES
        </Text>
      </Group>

      {!diagnoses || diagnoses.length === 0 ? (
        <Text size="xs" c="dimmed">
          No Active Diagnoses recorded.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={350}>
          <Table verticalSpacing="xs" highlightOnHover fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ width: 90, fontWeight: 800 }}>ICD-10</Table.Th>
                <Table.Th style={{ fontWeight: 800 }}>Description</Table.Th>
                <Table.Th ta="right" style={{ width: 60, fontWeight: 800 }}>
                  Type
                </Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {diagnoses.map((diag, idx) => {
                const isPrimary = diag.type === "Primary";
                return (
                  <Table.Tr key={diag.code + idx}>
                    <Table.Td
                      fw={700}
                      style={{
                        fontFamily: "var(--mantine-font-family-monospace)",
                      }}
                    >
                      {diag.code}
                    </Table.Td>
                    <Table.Td style={{ fontSize: "11.5px" }}>
                      {diag.desc}
                    </Table.Td>
                    <Table.Td ta="right">
                      <Badge
                        size="xs"
                        color={isPrimary ? "orange" : "gray"}
                        variant="light"
                      >
                        {isPrimary ? "pdx" : "sdx"}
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
