import {
  Card,
  Group,
  Text,
  Table,
  Badge,
  Tooltip,
  Button,
} from "@mantine/core";
import { History, ExternalLink } from "lucide-react";

interface Attachment {
  reportedDate: string;
  name: string;
  category: string;
  downloadUrl?: string;
}

interface LabResultsProps {
  attachments: Attachment[];
  openPdfInNewTab: (url: string) => void;
}

export function LabResults({ attachments, openPdfInNewTab }: LabResultsProps) {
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
        <History size={14} color="orange" />
        <Text size="xs" fw={800}>
          LAB & RADIOLOGY RESULTS
        </Text>
        <Badge size="xs" variant="outline" color="gray">
          {attachments?.length || 0}
        </Badge>
      </Group>

      {!attachments || attachments.length === 0 ? (
        <Text size="xs" c="dimmed">
          No result documents recorded.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={400}>
          <Table striped highlightOnHover fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Report Date</Table.Th>
                <Table.Th>Name</Table.Th>
                <Table.Th ta="right">Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {attachments.map((item, i) => (
                <Table.Tr key={i}>
                  <Table.Td style={{ whiteSpace: "nowrap" }}>
                    {item.reportedDate}
                  </Table.Td>
                  <Table.Td>
                    <Text
                      truncate="end"
                      fw={600}
                      maw={{ base: 180, xs: 220, sm: 300 }}
                      fz="xs"
                    >
                      {item.name}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    {item.downloadUrl ? (
                      <Tooltip
                        label="Open report document"
                        openDelay={0}
                        closeDelay={0}
                        withinPortal
                        zIndex={3000}
                      >
                        <Button
                          size="xxs"
                          variant="outline"
                          color="orange"
                          leftSection={<ExternalLink size={11} />}
                          onClick={() => openPdfInNewTab(item.downloadUrl!)}
                          fz={10}
                          h={22}
                          px={8}
                        >
                          Open
                        </Button>
                      </Tooltip>
                    ) : (
                      "-"
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Card>
  );
}
