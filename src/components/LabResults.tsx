import { Table, Tooltip, Button, Text } from '@mantine/core'
import { ExternalLink } from 'lucide-react'
import { DataTableCard } from './common/DataTableCard'

interface Attachment {
  reportedDate: string
  name: string
  category: string
  downloadUrl?: string
}

interface LabResultsProps {
  attachments: Attachment[]
  openPdfInNewTab: (url: string) => void
}

const LAB_COLUMNS = [
  { label: 'Report Date', width: 130 },
  { label: 'Name' },
  { label: 'Action', width: 75, align: 'right' as const }
]

export function LabResults({ attachments, openPdfInNewTab }: LabResultsProps) {
  const isEmpty = !attachments || attachments.length === 0

  return (
    <DataTableCard
      title="LAB & RADIOLOGY RESULTS"
      count={attachments?.length || 0}
      columns={LAB_COLUMNS}
      isEmpty={isEmpty}
      emptyText="No result documents recorded."
      verticalSpacing="2px"
      horizontalSpacing="xs"
    >
      {attachments?.map((item, i) => (
        <Table.Tr key={i}>
          <Table.Td style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
            <Text size="xs" fw={400} fz={11}>
              {item.reportedDate}
            </Text>
          </Table.Td>
          <Table.Td style={{ padding: '3px 8px' }}>
            <Tooltip label={item.name} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
              <Text size="xs" fz={11} truncate>
                {item.name}
              </Text>
            </Tooltip>
          </Table.Td>
          <Table.Td ta="right" style={{ padding: '2px 8px' }}>
            {item.downloadUrl ? (
              <Tooltip label="Open report document" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Button
                  size="xxs"
                  variant="outline"
                  color="orange"
                  leftSection={<ExternalLink size={10} />}
                  onClick={() => openPdfInNewTab(item.downloadUrl!)}
                  h={20}
                  fz={10}
                  px={6}
                >
                  Open
                </Button>
              </Tooltip>
            ) : (
              <Text size="xs" c="dimmed">
                -
              </Text>
            )}
          </Table.Td>
        </Table.Tr>
      ))}
    </DataTableCard>
  )
}
