import { useState, useEffect, useRef } from 'react'
import { Table, Tooltip, Text, Group, Loader } from '@mantine/core'
import { DatePickerInput, DatesRangeValue } from '@mantine/dates'
import { Calendar } from 'lucide-react'
import { useThemeStore } from '../theme'
import { DataTableCard } from './common/DataTableCard'
import { resolveRealEncounterStartTime } from '../utils/formatters'
import { getDefaultDatePreset, formatApiDate } from '../utils/dateUtils'
import { ehrService } from '../services/EhrService'

interface Visit {
  display_encounter?: string
  display_encounter_configno?: string
  start_date?: string
  actual_encounter_start_date?: string
  invoice_date?: string
  inv_date?: string
  phy_name?: string
  appointment_status?: string
  payer_type?: string
  payer_pay?: any
  patient_payable?: any
}

interface VisitsTimelineProps {
  visits: Visit[]
  currentEncounter?: string
  selectedRow?: any
}

const VISITS_COLUMNS = [
  { label: 'Encounter', width: 140 },
  { label: 'Status', width: 100 },
  { label: 'Enc. Date', width: 110 },
  { label: 'Doctor', width: 150 },
  { label: 'Payer Type', width: 110 },
  { label: 'Payer', align: 'right' as const, width: 90 },
  { label: 'Patient', align: 'right' as const, width: 90 }
]

export function VisitsTimeline({ visits, currentEncounter, selectedRow }: VisitsTimelineProps) {
  const primaryColor = useThemeStore((state) => state.primaryColor)
  const cleanCurrentEnc = (currentEncounter || '').trim().toUpperCase()

  const [displayVisits, setDisplayVisits] = useState<Visit[]>(visits || [])
  const [dateRange, setDateRange] = useState<DatesRangeValue>(() => getDefaultDatePreset(selectedRow))
  const [loading, setLoading] = useState(false)

  // Track initial mount / prop update to reset filters on new encounter
  const prevVisitsRef = useRef(visits)
  const prevRowRef = useRef(selectedRow)

  useEffect(() => {
    if (prevVisitsRef.current !== visits || prevRowRef.current !== selectedRow) {
      prevVisitsRef.current = visits
      prevRowRef.current = selectedRow
      setDisplayVisits(visits || [])
      setDateRange(getDefaultDatePreset(selectedRow))
    }
  }, [visits, selectedRow])

  const handleDateRangeChange = async (val: DatesRangeValue) => {
    setDateRange(val)

    const [start, end] = val
    if (start && end) {
      if (!selectedRow) return
      setLoading(true)
      try {
        const fromDate = formatApiDate(start)
        const toDate = formatApiDate(end)
        const newVisits = await ehrService.fetchVisits(selectedRow, fromDate, toDate)
        setDisplayVisits(newVisits)
      } catch (err) {
        console.error('[VisitsTimeline] Failed to reload visits for custom range:', err)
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
          const newVisits = await ehrService.fetchVisits(selectedRow, fromDate, toDate)
          setDisplayVisits(newVisits)
        } catch (err) {
          console.error('[VisitsTimeline] Failed to reload visits for default preset:', err)
        } finally {
          setLoading(false)
        }
      }
    }
  }

  const isEmpty = !displayVisits || displayVisits.length === 0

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
      title="VISIT HISTORY"
      count={displayVisits?.length || 0}
      action={headerAction}
      columns={VISITS_COLUMNS}
      isEmpty={isEmpty}
      emptyText={loading ? 'Reloading visit history...' : 'No historic visits found.'}
      verticalSpacing="2px"
      horizontalSpacing="xs"
    >
      {displayVisits?.map((visit, index) => {
        const status = visit.appointment_status || 'Consulted'
        const isSelfPay = (visit.payer_type || '').trim().toLowerCase() === 'self pay'

        const rawVisitEnc = visit.display_encounter || visit.display_encounter_configno || ''
        const cleanVisitEnc = rawVisitEnc.trim().toUpperCase()
        const isCurrent = Boolean(
          cleanCurrentEnc &&
          cleanVisitEnc &&
          (cleanVisitEnc === cleanCurrentEnc ||
            cleanVisitEnc.endsWith(cleanCurrentEnc) ||
            cleanCurrentEnc.endsWith(cleanVisitEnc))
        )

        const encDate = resolveRealEncounterStartTime(visit)
        const invDate = visit.start_date || visit.invoice_date || visit.inv_date || ''
        const hasDiffDate = Boolean(invDate && encDate && invDate !== encDate)

        return (
          <Table.Tr
            key={index}
            style={{
              backgroundColor: isCurrent ? `var(--mantine-color-${primaryColor}-light)` : undefined,
              fontWeight: isCurrent ? 800 : undefined
            }}
          >
            <Table.Td style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              <Text size="xs" fz={11} fw={isCurrent ? 800 : 400}>
                {rawVisitEnc || 'Encounter'}
              </Text>
            </Table.Td>

            <Table.Td style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              <Text size="xs" fz={11} fw={isCurrent ? 800 : 400} c={isCurrent ? undefined : 'dimmed'}>
                {status}
              </Text>
            </Table.Td>

            <Table.Td style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              {hasDiffDate ? (
                <Tooltip label={`Invoice Date : ${invDate}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                  <Text size="xs" fz={11} fw={isCurrent || hasDiffDate ? 800 : 400} style={{ textDecoration: 'underline', cursor: 'help' }}>
                    {encDate}
                  </Text>
                </Tooltip>
              ) : (
                <Text size="xs" fz={11} fw={isCurrent ? 800 : 400}>
                  {encDate || '-'}
                </Text>
              )}
            </Table.Td>

            <Table.Td style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              <Text size="xs" fz={11} fw={isCurrent ? 800 : 400} truncate style={{ maxWidth: 140 }}>
                {visit.phy_name || 'N/A'}
              </Text>
            </Table.Td>

            <Table.Td style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              <Text size="xs" fz={11} fw={isCurrent || isSelfPay ? 800 : 400}>
                {visit.payer_type || '-'}
              </Text>
            </Table.Td>

            <Table.Td ta="right" style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              <Text size="xs" fz={11} fw={isCurrent ? 800 : 400}>
                {visit.payer_pay !== undefined && visit.payer_pay !== null && visit.payer_pay !== ''
                  ? String(visit.payer_pay)
                  : '-'}
              </Text>
            </Table.Td>

            <Table.Td ta="right" style={{ whiteSpace: 'nowrap', padding: '3px 8px' }}>
              <Text size="xs" fz={11} fw={isCurrent ? 800 : 400}>
                {visit.patient_payable !== undefined && visit.patient_payable !== null && visit.patient_payable !== ''
                  ? String(visit.patient_payable)
                  : '-'}
              </Text>
            </Table.Td>
          </Table.Tr>
        )
      })}
    </DataTableCard>
  )
}
