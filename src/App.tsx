import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  AppShell,
  AppShellHeader,
  AppShellMain,
  Card,
  Group,
  Text,
  TextInput,
  Button,
  ActionIcon,
  Badge,
  Table,
  Menu,
  Modal,
  Box,
  Tooltip,
  ScrollArea,
  Stack,
  Center,
  Paper,
  useMantineColorScheme,
  Flex,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  Search,
  ChevronDown,
  Settings,
  Sun,
  Moon,
  Database,
  Calendar,
  History,
  Activity,
  Trash2,
  ExternalLink,
  FileText,
  RefreshCw,
  Clipboard,
} from 'lucide-react'

import { dbService, CacheMetadata } from './services/BrowserDbService'
import { ehrService } from './services/EhrService'

export default function App() {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme()

  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [encounterData, setEncounterData] = useState<any | null>(null)
  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mini_app_search_history')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  const [showSettings, setShowSettings] = useState(false)
  const [cachedList, setCachedList] = useState<CacheMetadata[]>([])


  const loadCacheMetadata = useCallback(async () => {
    try {
      const list = await dbService.listCached()
      setCachedList(list)
    } catch (err: any) {
      console.error('Error fetching cache list:', err.message)
    }
  }, [])

  useEffect(() => {
    document.title = `lt-mini v${__APP_VERSION__}`
    const initApp = async () => {
      try {
        const list = await dbService.listCached()
        setCachedList(list)
        if (list.length > 0) {
          const sorted = [...list].sort((a, b) => new Date(b.cachedAt).getTime() - new Date(a.cachedAt).getTime())
          const latest = sorted[0]
          const record = await dbService.getEncounter(latest.encounterNo)
          if (record) {
            setEncounterData(record.data)
            setSearchQuery(latest.encounterNo)
            notifications.show({
              title: 'Last Session Restored',
              message: `Loaded latest cached encounter: ${latest.encounterNo} (${latest.patientName}).`,
              color: 'orange',
              icon: <Database size={16} />,
            })
          }
        }
      } catch (err: any) {
        console.error('Error on initial mount load:', err.message)
      }
    }
    initApp()
  }, [])

  const triggerSearch = async (queryToSearch?: string, forceRefresh = false) => {
    const query = (queryToSearch || searchQuery).trim()
    if (!query) {
      notifications.show({
        title: 'Search Query Empty',
        message: 'Please enter a valid encounter number.',
        color: 'yellow',
      })
      return
    }

    setLoading(true)
    setEncounterData(null)

    try {
      if (!forceRefresh) {
        const cachedRecord = await dbService.getEncounter(query)
        if (cachedRecord) {
          setEncounterData(cachedRecord.data)
          notifications.show({
            title: 'Cache Hit (Gzip IndexedDB)',
            message: `Loaded record for ${query} instantly (0ms retrieval / ${formatBytes(cachedRecord.sizeBytes)}).`,
            color: 'green',
            icon: <Database size={16} />,
          })
          updateHistory(query)
          setLoading(false)
          return
        }
      }

      notifications.show({
        id: 'ehr-fetch-toast',
        title: 'Querying EHR Server',
        message: `Performing live Nursing search for "${query}"...`,
        loading: true,
        autoClose: false,
      })

      const searchResult = await ehrService.searchEncounter(query)
      const resolvedRow = searchResult.selected
      const bundle = await ehrService.loadEncounterBundle(resolvedRow)

      const patientName = resolvedRow.patient_name || 'Anonymous'
      const canonicalId = String(resolvedRow.display_encounter_configno || query).toUpperCase()

      const sizeBytes = await dbService.storeEncounter(canonicalId, patientName, bundle)
      await loadCacheMetadata()

      setEncounterData(bundle)
      updateHistory(canonicalId)

      notifications.update({
        id: 'ehr-fetch-toast',
        title: 'Success',
        message: `Loaded real-time bundle from EHR. Cached compressed (${formatBytes(sizeBytes)}).`,
        color: 'green',
        loading: false,
        autoClose: 3000,
      })
    } catch (err: any) {
      console.error(err)
      notifications.update({
        id: 'ehr-fetch-toast',
        title: 'Fetch Error',
        message: err.message || 'Failed to fetch encounter data.',
        color: 'red',
        loading: false,
        autoClose: 5000,
      })
    } finally {
      setLoading(false)
    }
  }

  const updateHistory = (newEncounter: string) => {
    const clean = newEncounter.toUpperCase().trim()
    setSearchHistory((prev) => {
      const filtered = prev.filter((item) => item !== clean)
      const updated = [clean, ...filtered].slice(0, 10)
      localStorage.setItem('mini_app_search_history', JSON.stringify(updated))
      return updated
    })
  }

  const clearHistory = () => {
    localStorage.removeItem('mini_app_search_history')
    setSearchHistory([])
    notifications.show({
      title: 'Search History Cleared',
      message: 'Local autocomplete list purged.',
      color: 'blue',
    })
  }

  const handleClearDbCache = async () => {
    if (window.confirm('Are you sure you want to completely clear the local database cache?')) {
      await dbService.clearAll()
      await loadCacheMetadata()
      setEncounterData(null)
      notifications.show({
        title: 'Database Cache Cleared',
        message: 'All compressed IndexedDB assets deleted.',
        color: 'red',
      })
    }
  }

  const handleRemoveCacheItem = async (eNo: string) => {
    await dbService.removeEncounter(eNo)
    await loadCacheMetadata()
    if (encounterData?.selected?.display_encounter_configno?.toUpperCase() === eNo.toUpperCase()) {
      setEncounterData(null)
    }
    notifications.show({
      title: 'Cached Item Removed',
      message: `${eNo} deleted from local space.`,
      color: 'blue',
    })
  }

  function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const totalCacheBytes = useMemo(() => {
    return cachedList.reduce((acc, c) => acc + c.sizeBytes, 0)
  }, [cachedList])

  const openPdfInNewTab = (url: string) => {
    if (!url) return
    window.open(url, '_blank')
  }

  const handlePasteAndLoad = async () => {
    try {
      const text = await navigator.clipboard.readText()
      const cleanText = text.trim()
      if (cleanText) {
        setSearchQuery(cleanText)
        triggerSearch(cleanText, false)
      } else {
        notifications.show({
          title: 'Clipboard Empty',
          message: 'No readable text in clipboard.',
          color: 'yellow',
        })
      }
    } catch (err: any) {
      notifications.show({
        title: 'Clipboard Access Denied',
        message: 'Could not read clipboard. Please check browser permissions.',
        color: 'red',
      })
    }
  }

  function renderHeader() {
    return (
      <Group justify="space-between" h="100%" px="md" gap="xs">
         <Group gap="xs">
          <Database size={18} color="orange" />
          <Text fw={800} fz="14px" ff="Outfit, var(--mantine-font-family)">
            lt-mini <Text span fw={400} fz={11} c="dimmed">v{__APP_VERSION__}</Text>
          </Text>
         </Group>

        {encounterData && (
          <Group gap="md" px="md" h="100%" align="center">
            <Text fz="xs" fw={700} c="text" tt="ellipsis" maw={180} title={encounterData.selected?.patient_name || '-'}>
              {encounterData.selected?.patient_name || '-'}
            </Text>
            <Text fz="xs" c="dimmed">|</Text>
            <Text fz="xs" fw={700} c="orange">
              {encounterData.selected?.description || encounterData.selected?.gender || 'N/A'}
            </Text>
            <Text fz="xs" c="dimmed">|</Text>
            <Text fz="xs" fw={700} c="text">
              {encounterData.selected?.age_years ? `${encounterData.selected.age_years} Y` : (encounterData.selected?.age || 'N/A')}
            </Text>
            <Text fz="xs" c="dimmed">|</Text>
            <Text fz="xs" fw={700} c="text" tt="ellipsis" maw={140} title={encounterData.selected?.phy_name || encounterData.selected?.physician_name || 'N/A'}>
              {encounterData.selected?.phy_name || encounterData.selected?.physician_name || 'N/A'}
            </Text>
          </Group>
        )}

        <Group gap="xs">
          <TextInput
            placeholder="Encounter Suffix (e.g. 11255)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && triggerSearch()}
            leftSection={<Search size={13} color="dimmed" />}
            size="xs"
            w={220}
            disabled={loading}
          />
          <Button onClick={() => triggerSearch()} color="orange" loading={loading} size="xs">
            Search
          </Button>
          <Tooltip label="Force Refresh EHR (Clear Cache & Fetch Live)" openDelay={0} closeDelay={0}>
            <ActionIcon onClick={() => triggerSearch(undefined, true)} color="orange" variant="outline" loading={loading} size="sm">
              <RefreshCw size={14} />
            </ActionIcon>
          </Tooltip>

          <Tooltip label="Paste from Clipboard & Load" openDelay={0} closeDelay={0}>
            <ActionIcon onClick={handlePasteAndLoad} color="orange" variant="outline" loading={loading} size="sm">
              <Clipboard size={14} />
            </ActionIcon>
          </Tooltip>

          {searchHistory.length > 0 && (
            <Menu shadow="md" width={180} position="bottom-end">
              <Menu.Target>
                <Button variant="subtle" color="gray" size="xs" rightSection={<ChevronDown size={12} />}>
                  History
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label c="dimmed">Recent Searches</Menu.Label>
                {searchHistory.map((id) => (
                  <Menu.Item
                    key={id}
                    onClick={() => {
                      setSearchQuery(id)
                      triggerSearch(id)
                    }}
                    fz="xs"
                    c="text"
                  >
                    {id}
                  </Menu.Item>
                ))}
                <Menu.Divider />
                <Menu.Item onClick={clearHistory} color="red" fz="xs" fw={600} leftSection={<Trash2 size={12} />}>
                  Clear History
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}

          <Tooltip label="Swap Color Theme" openDelay={0} closeDelay={0}>
            <ActionIcon onClick={toggleColorScheme} variant="subtle" color="gray" size="sm">
              {colorScheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </ActionIcon>
          </Tooltip>

          <Tooltip label="Settings & Cache" openDelay={0} closeDelay={0}>
            <ActionIcon onClick={() => setShowSettings(true)} variant="subtle" color="gray" size="sm">
              <Settings size={14} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
    )
  }

  function renderPlaceholder() {
    return (
      <Center flex={1}>
        <Paper p="lg" withBorder maw={400}>
          <Center>
            <Database size={24} color="orange" />
          </Center>
          <Text fw={800} fz="16px" ta="center" ff="Outfit, var(--mantine-font-family)">
            Direct EHR Portal
          </Text>
          <Text size="xs" c="dimmed" ta="center" mt="xs">
            Enter an encounter suffix in the top header to load the clinical summary, ICD diagnoses, lab results, and prior visit history.
          </Text>
        </Paper>
      </Center>
    )
  }

  function processSummaryHtml(html: string): string {
    if (!html) return ''
    
    // Remove duplicate nested page tags
    let clean = html
      .replace(/<!DOCTYPE html>/gi, '')
      .replace(/<body[^>]*>/gi, '')
      .replace(/<\/body>/gi, '')
      .replace(/<\/html>/gi, '')

    // Convert spacing divs into standard unified block spacers
    clean = clean.replace(/<div style=["']?line-height:\s*(200%|70%)["']?[^>]*><br><\/div>/gi, '<div class="clinical-line-break"></div>')
    clean = clean.replace(/<div style=["']?line-height:\s*(200%|70%)["']?[^>]*><br\s*\/><\/div>/gi, '<div class="clinical-line-break"></div>')

    // Standard clinical titles to isolate and wrap in block headings
    const sections = [
      'Known Allergy\\s*:',
      'Patient\\s+Complaints\\s*:',
      'History\\s+of\\s+Present\\s+illness\\s*\\(HPI\\)\\s*:',
      'Family\\s+History\\s*:',
      'Vitals\\s*:',
      'Diagnosed\\s+Problems\\s*:',
      'Plan\\s+Notes\\s*:',
      'Procedure\\s+Orders\\s*:',
      'Procedure\\s+Notes\\s*:'
    ]

    for (const section of sections) {
      const regex = new RegExp(`<b>(${section})\\s*<\\/b>`, 'gi')
      clean = clean.replace(regex, '<div class="clinical-section-title"><b>$1</b></div>')
    }

    return clean
  }

  function renderClinicalSummary() {
    if (!encounterData) return null
    return (
      <Stack gap={0} flex={1} h="100%">
        <Group px="md" py="xs" bd="1px solid var(--mantine-color-border)" bg="var(--mantine-color-default-hover)" justify="space-between" align="center">
          <Group gap="xs">
            <FileText size={14} color="orange" />
            <Text size="xs" fw={800}>CLINICAL SUMMARY DOCUMENT</Text>
          </Group>
          <Tooltip label="Open direct printable PDF summary" openDelay={0} closeDelay={0}>
            <Button
              size="xxs"
              variant="outline"
              color="orange"
              leftSection={<ExternalLink size={11} />}
              onClick={() => {
                const url = ehrService.getSummaryPdfUrl(encounterData.selected)
                openPdfInNewTab(url)
              }}
              fz={10}
              h={22}
              px={8}
            >
              Open PDF
            </Button>
          </Tooltip>
        </Group>

        <Box flex={1} style={{ overflow: 'hidden' }}>
          <ScrollArea h="100%" p="md">
            <div
              className="clinical-summary-html"
              style={{
                color: 'var(--mantine-color-text)',
                lineHeight: 1.5,
              }}
              dangerouslySetInnerHTML={{ __html: processSummaryHtml(encounterData.summaryHtml) }}
            />
          </ScrollArea>
        </Box>
      </Stack>
    )
  }

  function renderDiagnoses() {
    if (!encounterData) return null
    return (
      <Card withBorder radius="md" p="md">
        <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-border)' }}>
          <Activity size={14} color="orange" />
          <Text size="xs" fw={800}>ACTIVE DIAGNOSES (ICD-10)</Text>
        </Group>

        {encounterData.diagnoses?.length === 0 ? (
          <Text size="xs" c="dimmed">No ICD Diagnoses loaded.</Text>
        ) : (
          <Stack gap="xs">
            {encounterData.diagnoses?.map((diag: any, idx: number) => (
              <Box key={diag.code + idx} style={{ borderLeft: diag.type === 'Primary' ? '3px solid var(--mantine-color-orange-5)' : '2px solid var(--mantine-color-border)' }} pl="xs" py={4}>
                <Group gap="xs" align="center" mb={2}>
                  <Badge size="xs" color={diag.type === 'Primary' ? 'orange' : 'gray'}>
                    {diag.code}
                  </Badge>
                  <Text size="xs" fw={700}>{diag.type} Diagnosis</Text>
                </Group>
                <Text size="xs" c="dimmed">{diag.desc}</Text>
              </Box>
            ))}
          </Stack>
        )}
      </Card>
    )
  }

  function renderResults() {
    if (!encounterData) return null
    return (
      <Card withBorder radius="md" p="md">
        <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-border)' }} wrap="wrap" align="center">
          <History size={14} color="orange" />
          <Text size="xs" fw={800}>LAB & RADIOLOGY RESULTS</Text>
          <Badge size="xs" variant="outline" color="gray">
            {encounterData.attachments?.length || 0}
          </Badge>
        </Group>

        {encounterData.attachments?.length === 0 ? (
          <Text size="xs" c="dimmed">No result documents recorded.</Text>
        ) : (
          <Table striped highlightOnHover fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Report Date</Table.Th>
                <Table.Th>Name</Table.Th>
                <Table.Th ta="right">Action</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {encounterData.attachments.map((item: any, i: number) => (
                <Table.Tr key={i}>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{item.reportedDate}</Table.Td>
                  <Table.Td fw={600} style={{ wordBreak: 'break-all' }}>{item.name}</Table.Td>
                  <Table.Td ta="right">
                    {item.downloadUrl ? (
                      <Tooltip label="Open report document" openDelay={0} closeDelay={0}>
                        <Button
                          size="xxs"
                          variant="outline"
                          color="orange"
                          leftSection={<ExternalLink size={11} />}
                          onClick={() => openPdfInNewTab(item.downloadUrl)}
                          fz={10}
                          h={22}
                          px={8}
                        >
                          Open
                        </Button>
                      </Tooltip>
                    ) : '-'}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Card>
    )
  }

  function renderVisits() {
    if (!encounterData) return null
    return (
      <Card withBorder radius="md" p="md">
        <Group gap="xs" mb="xs" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-border)' }} wrap="wrap" align="center">
          <Calendar size={14} color="orange" />
          <Text size="xs" fw={800}>VISIT CONSULTATION TIMELINE</Text>
          <Badge size="xs" variant="outline" color="gray">
            {encounterData.visits?.length || 0}
          </Badge>
        </Group>

        {encounterData.visits?.length === 0 ? (
          <Text size="xs" c="dimmed">No historic visits found.</Text>
        ) : (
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
              {encounterData.visits.map((visit: any, index: number) => {
                const status = visit.appointment_status || 'Consulted'
                const isFinal = status === 'Finalized' || status === 'Billed'
                return (
                  <Table.Tr key={index}>
                    <Table.Td fw={600}>
                      {visit.display_encounter || visit.display_encounter_configno || 'Encounter'}
                    </Table.Td>
                    <Table.Td style={{ whiteSpace: 'nowrap' }}>
                      {visit.start_date || visit.actual_encounter_start_date}
                    </Table.Td>
                    <Table.Td maw={120} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {visit.phy_name || 'N/A'}
                    </Table.Td>
                    <Table.Td ta="right">
                      <Badge size="xs" color={isFinal ? 'green' : 'gray'}>
                        {status}
                      </Badge>
                    </Table.Td>
                  </Table.Tr>
                )
              })}
            </Table.Tbody>
          </Table>
        )}
      </Card>
    )
  }

  return (
    <>
      <AppShell
        header={{ height: 46 }}
        styles={{ main: { backgroundColor: 'var(--mantine-color-body)' } }}
      >
        <AppShellHeader style={{ borderBottom: '1px solid var(--mantine-color-border)' }} bg="var(--mantine-color-body)" zIndex={100} p={0}>
          {renderHeader()}
        </AppShellHeader>
        <AppShellMain h="calc(100dvh - 46px)" display="flex" style={{ overflow: 'hidden', flexDirection: 'column' }}>
          {!encounterData ? renderPlaceholder() : (
            <Flex h="100%" w="100%" gap={0} align="stretch">
              <Box w="50%" h="100%" display="flex" style={{ borderRight: '1px solid var(--mantine-color-border)', flexDirection: 'column', overflow: 'hidden' }}>
                {renderClinicalSummary()}
              </Box>
              <Box w="50%" h="100%" display="flex" style={{ flexDirection: 'column', overflow: 'hidden' }}>
                <ScrollArea h="100%" p="md">
                  <Stack gap="md" pb="md">
                    {renderDiagnoses()}
                    {renderResults()}
                    {renderVisits()}
                  </Stack>
                </ScrollArea>
              </Box>
            </Flex>
          )}
        </AppShellMain>
      </AppShell>

      <Modal
        opened={showSettings}
        onClose={() => setShowSettings(false)}
        title={<Text fw={800} fz="sm" ff="Outfit, var(--mantine-font-family)">Database Cache Control</Text>}
        size="md"
        centered
      >
        <Stack gap="md">
          {/* Cache Analytics Banner */}
          <Paper withBorder radius="md" p="md" bg="var(--mantine-color-default-hover)" style={{ borderStyle: 'dashed' }}>
            <Flex justify="space-between" align="center">
              <Box>
                <Text size="xs" fw={800} c="orange" mb={2}>STORAGE QUANTUM</Text>
                <Group gap="xs">
                  <Text size="lg" fw={900}>{formatBytes(totalCacheBytes)}</Text>
                  <Badge size="xs" color="gray" variant="outline">
                    {cachedList.length} {cachedList.length === 1 ? 'Record' : 'Records'}
                  </Badge>
                </Group>
              </Box>
              <Button
                size="xs"
                variant="light"
                color="red"
                leftSection={<Trash2 size={12} />}
                disabled={cachedList.length === 0}
                onClick={handleClearDbCache}
              >
                Clear All Cache
              </Button>
            </Flex>
          </Paper>

          {/* Cached Records Inventory List */}
          <Box>
            <Text size="xs" fw={800} mb="xs" c="dimmed" style={{ letterSpacing: '0.05em' }}>
              CACHED ENCOUNTERS INVENTORY
            </Text>

            <ScrollArea h={240} bd="1px solid var(--mantine-color-border)" style={{ borderRadius: 'var(--mantine-radius-md)' }} p={6}>
              {cachedList.length === 0 ? (
                <Center p="xl" style={{ flexDirection: 'column', height: '220px' }}>
                  <Database size={24} color="gray" style={{ opacity: 0.4, marginBottom: '8px' }} />
                  <Text size="xs" c="dimmed" fw={600}>Database cache is empty.</Text>
                  <Text size="xxs" c="dimmed" ta="center" mt={2}>Fetch new encounters to index them locally.</Text>
                </Center>
              ) : (
                <Stack gap="xs">
                  {cachedList.map((c) => (
                    <Group key={c.encounterNo} justify="space-between" p="xs" style={{ borderBottom: '1px solid var(--mantine-color-border)', borderRadius: 'var(--mantine-radius-sm)' }}>
                      <Box>
                        <Group gap={6} align="center">
                          <Text size="xs" fw={800} c="orange">{c.encounterNo}</Text>
                        </Group>
                        <Text size="xxs" fw={600} style={{ margin: '2px 0 1px 0' }}>{c.patientName}</Text>
                        <Text size="xxs" c="dimmed">
                          Size: {formatBytes(c.sizeBytes)} • Saved: {new Date(c.cachedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                        </Text>
                      </Box>
                      <Tooltip label="Delete single record from cache" openDelay={0} closeDelay={0}>
                        <ActionIcon size="sm" variant="subtle" color="red" onClick={() => handleRemoveCacheItem(c.encounterNo)}>
                          <Trash2 size={12} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  ))}
                </Stack>
              )}
            </ScrollArea>
          </Box>
        </Stack>
      </Modal>
    </>
  )
}