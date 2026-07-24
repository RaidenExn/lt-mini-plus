import { useState, useEffect, useRef } from 'react'
import { Table, Tooltip, Button, Text, Group, Loader } from '@mantine/core'
import { ExternalLink, Calendar } from 'lucide-react'
import { DatePickerInput, DatesRangeValue } from '@mantine/dates'
import { DataTableCard } from './common/DataTableCard'
import { useThemeStore } from '../theme'
import { getDefaultDatePreset, formatApiDate } from '../utils/dateUtils'
import { ehrService } from '../services/EhrService'

interface Attachment {
  reportedDate: string
  name: string
  category: string
  downloadUrl?: string
}

interface LabResultsProps {
  attachments: Attachment[]
  openPdfInNewTab: (url: string) => void
  selectedRow?: any
}

const LAB_COLUMNS = [
  { label: 'Report Date', width: 130 },
  { label: 'Name' },
  { label: 'Action', width: 75, align: 'right' as const }
]

export function LabResults({ attachments, openPdfInNewTab, selectedRow }: LabResultsProps) {
  const primaryColor = useThemeStore((state) => state.primaryColor)

  const [displayAttachments, setDisplayAttachments] = useState<Attachment[]>(attachments || [])
  const [dateRange, setDateRange] = useState<DatesRangeValue>(() => getDefaultDatePreset(selectedRow))
  const [loading, setLoading] = useState(false)

  const prevAttachmentsRef = useRef(attachments)
  const prevRowRef = useRef(selectedRow)

  useEffect(() => {
    if (prevAttachmentsRef.current !== attachments || prevRowRef.current !== selectedRow) {
      prevAttachmentsRef.current = attachments
      prevRowRef.current = selectedRow
      setDisplayAttachments(attachments || [])
      setDateRange(getDefaultDatePreset(selectedRow))
    }
  }, [attachments, selectedRow])

  const handleDateRangeChange = async (val: DatesRangeValue) => {
    setDateRange(val)

    const [start, end] = val
    if (start && end) {
      if (!selectedRow) return
      setLoading(true)
      try {
        const fromDate = formatApiDate(start)
        const toDate = formatApiDate(end)
        const newAttachments = await ehrService.fetchAttachments(selectedRow, fromDate, toDate)
        setDisplayAttachments(newAttachments)
      } catch (err) {
        console.error('[LabResults] Failed to reload attachments for custom range:', err)
      } finally {
        setLoading(false)
      }
    } else if (!start && !end) {
      // Cleared filter -> reset to default preset
      const defaultPreset = getDefaultDatePreset(selectedRow)
      setDateRange(defaultPreset)
      if (selectedRow) {
        setLoading(true)
        try {
          const fromDate = formatApiDate(defaultPreset[0])
          const toDate = formatApiDate(defaultPreset[1])
          const newAttachments = await ehrService.fetchAttachments(selectedRow, fromDate, toDate)
          setDisplayAttachments(newAttachments)
        } catch (err) {
          console.error('[LabResults] Failed to reload attachments for default preset:', err)
        } finally {
          setLoading(false)
        }
      }
    }
  }

  const isEmpty = !displayAttachments || displayAttachments.length === 0

  const headerAction = (
    <Group gap={6} align="center" wrap="nowrap">
      {loading && <Loader size={12} color={primaryColor} />}
      <DatePickerInput
        type="range"
        placeholder="Filter date range"
        leftSection={<Calendar size={12} />}
        value={dateRange}
        onChange={handleDateRangeChange}
        size="xs"
        clearable
        h={24}
        w={195}
        styles={{
          input: {
            height: '24px',
            minHeight: '24px',
            fontSize: '10px',
            fontWeight: 600,
            paddingLeft: '24px',
            paddingRight: '8px'
          }
        }}
      />
    </Group>
  )

  return (
    <DataTableCard
      title="LAB & RADIOLOGY RESULTS"
      count={displayAttachments?.length || 0}
      action={headerAction}
      columns={LAB_COLUMNS}
      isEmpty={isEmpty}
      emptyText={loading ? 'Reloading lab results...' : 'No result documents recorded.'}
      verticalSpacing="2px"
      horizontalSpacing="xs"
    >
      {displayAttachments?.map((item, i) => (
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
