import { useState, useEffect, useCallback } from "react";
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
  Box,
  Tooltip,
  ScrollArea,
  Stack,
  Center,
  Popover,
  useMantineColorScheme,
  Flex,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  Search,
  Settings,
  Sun,
  Moon,
  Database,
  Calendar,
  History,
  Activity,
  ExternalLink,
} from "lucide-react";

import { dbService, CacheMetadata } from "./services/BrowserDbService";
import { ehrService } from "./services/EhrService";
import { ClinicalSummary } from "./components/ClinicalSummary";
import { SettingsModal } from "./components/SettingsModal";

export default function App() {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();

  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [encounterData, setEncounterData] = useState<any | null>(null);
  const [cachedList, setCachedList] = useState<CacheMetadata[]>([]);
  const [popoverOpened, setPopoverOpened] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const loadCacheMetadata = useCallback(async () => {
    try {
      const list = await dbService.listCached();
      setCachedList(list);
    } catch (err: any) {
      console.error("Error fetching cache list:", err.message);
    }
  }, []);

  useEffect(() => {
    document.title = `lt-mini v${__APP_VERSION__}`;
    const initApp = async () => {
      try {
        const list = await dbService.listCached();
        setCachedList(list);
        if (list.length > 0) {
          const sorted = [...list].sort(
            (a, b) =>
              new Date(b.cachedAt).getTime() - new Date(a.cachedAt).getTime(),
          );
          const latest = sorted[0];
          const record = await dbService.getEncounter(latest.encounterNo);
          if (record) {
            setEncounterData(record.data);
            setSearchQuery(latest.encounterNo);
            notifications.show({
              title: "Last Session Restored",
              message: `Loaded latest cached encounter: ${latest.encounterNo} (${latest.patientName}).`,
              color: "orange",
              icon: <Database size={16} />,
            });
          }
        }
      } catch (err: any) {
        console.error("Error on initial mount load:", err.message);
      }
    };
    initApp();
  }, []);

  const triggerSearch = async (
    queryToSearch?: string,
    forceRefresh = false,
  ) => {
    const query = (queryToSearch || searchQuery).trim();
    if (!query) {
      notifications.show({
        title: "Search Query Empty",
        message: "Please enter a valid encounter number.",
        color: "yellow",
      });
      return;
    }

    setLoading(true);
    setEncounterData(null);

    try {
      if (!forceRefresh) {
        const cachedRecord = await dbService.getEncounter(query);
        if (cachedRecord) {
          setEncounterData(cachedRecord.data);
          notifications.show({
            title: "Cache Hit (Gzip IndexedDB)",
            message: `Loaded record for ${query} instantly (0ms retrieval / ${formatBytes(cachedRecord.sizeBytes)}).`,
            color: "green",
            icon: <Database size={16} />,
          });
          setLoading(false);
          return;
        }
      }

      notifications.show({
        id: "ehr-fetch-toast",
        title: "Querying EHR Server",
        message: `Performing live Nursing search for "${query}"...`,
        loading: true,
        autoClose: false,
      });

      const searchResult = await ehrService.searchEncounter(query);
      const resolvedRow = searchResult.selected;
      const bundle = await ehrService.loadEncounterBundle(resolvedRow);

      const patientName = resolvedRow.patient_name || "Anonymous";
      const canonicalId = String(
        resolvedRow.display_encounter_configno || query,
      ).toUpperCase();

      const sizeBytes = await dbService.storeEncounter(
        canonicalId,
        patientName,
        bundle,
      );
      await loadCacheMetadata();

      setEncounterData(bundle);

      notifications.update({
        id: "ehr-fetch-toast",
        title: "Success",
        message: `Loaded real-time bundle from EHR. Cached compressed (${formatBytes(sizeBytes)}).`,
        color: "green",
        loading: false,
        autoClose: 3000,
      });
    } catch (err: any) {
      console.error(err);
      notifications.update({
        id: "ehr-fetch-toast",
        title: "Fetch Error",
        message: err.message || "Failed to fetch encounter data.",
        color: "red",
        loading: false,
        autoClose: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleClearDbCache = async () => {
    if (
      window.confirm(
        "Are you sure you want to completely clear the local database cache?",
      )
    ) {
      await dbService.clearAll();
      await loadCacheMetadata();
      setEncounterData(null);
      notifications.show({
        title: "Database Cache Cleared",
        message: "All compressed IndexedDB assets deleted.",
        color: "red",
      });
    }
  };

  const handleRemoveCacheItem = async (eNo: string) => {
    await dbService.removeEncounter(eNo);
    await loadCacheMetadata();
    if (
      encounterData?.selected?.display_encounter_configno?.toUpperCase() ===
      eNo.toUpperCase()
    ) {
      setEncounterData(null);
    }
    notifications.show({
      title: "Cached Item Removed",
      message: `${eNo} deleted from local space.`,
      color: "blue",
    });
  };

  function formatBytes(bytes: number): string {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  const openPdfInNewTab = (url: string) => {
    if (!url) return;
    window.open(url, "_blank");
  };

  const handlePasteAndLoad = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleanText = text.trim();
      if (cleanText) {
        setSearchQuery(cleanText);
        triggerSearch(cleanText, false);
      } else {
        notifications.show({
          title: "Clipboard Empty",
          message: "No readable text in clipboard.",
          color: "yellow",
        });
      }
    } catch (err: any) {
      notifications.show({
        title: "Clipboard Access Denied",
        message: "Could not read clipboard. Please check browser permissions.",
        color: "red",
      });
    }
  };

  function renderHeader() {
    return (
      <Group justify="space-between" h="100%" px="md" gap="xs">
        <Group gap="xs">
          <Database size={18} color="orange" />
          <Text fw={800} fz="14px" ff="Outfit, var(--mantine-font-family)">
            lt-mini{" "}
            <Text span fw={400} fz={11} c="dimmed">
              v{__APP_VERSION__}
            </Text>
          </Text>
        </Group>

        {encounterData && (
          <Group gap="md" px="md" h="100%" align="center" visibleFrom="sm">
            <Text
              fz="xs"
              fw={700}
              c="text"
              truncate
              maw={180}
              title={encounterData.selected?.patient_name || "-"}
            >
              {encounterData.selected?.patient_name || "-"}
            </Text>
            <Text fz="xs" c="dimmed">
              |
            </Text>
            <Text fz="xs" fw={700} c="orange">
              {encounterData.selected?.description ||
                encounterData.selected?.gender ||
                "N/A"}
            </Text>
            <Text fz="xs" c="dimmed">
              |
            </Text>
            <Text fz="xs" fw={700} c="text">
              {encounterData.selected?.age_years
                ? `${encounterData.selected.age_years} Y`
                : encounterData.selected?.age || "N/A"}
            </Text>
            <Text fz="xs" c="dimmed">
              |
            </Text>
            <Text
              fz="xs"
              fw={700}
              c="text"
              truncate
              maw={140}
              title={
                encounterData.selected?.phy_name ||
                encounterData.selected?.physician_name ||
                "N/A"
              }
            >
              {encounterData.selected?.phy_name ||
                encounterData.selected?.physician_name ||
                "N/A"}
            </Text>
          </Group>
        )}

        <Group gap="xs">
          <Button
            onClick={() => triggerSearch(undefined, true)}
            color="orange"
            variant="outline"
            loading={loading}
            size="xs"
            fz={11}
          >
            force refresh
          </Button>

          <Popover
            opened={popoverOpened}
            onChange={setPopoverOpened}
            width="target"
            position="bottom"
            radius="md"
            shadow="md"
          >
            <Popover.Target>
              <TextInput
                placeholder="Encounter Suffix (e.g. 11255)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setPopoverOpened(true)}
                onKeyDown={(e) =>
                  e.key === "Enter" &&
                  (setPopoverOpened(false), triggerSearch())
                }
                leftSection={<Search size={13} color="dimmed" />}
                size="xs"
                w={200}
                disabled={loading}
              />
            </Popover.Target>
            <Popover.Dropdown p={4}>
              {cachedList.length === 0 ? (
                <Text size="xs" p="xs" c="dimmed">
                  No recently loaded encounters.
                </Text>
              ) : (
                <Stack gap={2}>
                  <Text
                    size="xxs"
                    fw={800}
                    c="dimmed"
                    px="xs"
                    py={4}
                    style={{
                      borderBottom: "1px solid var(--mantine-color-border)",
                    }}
                  >
                    RECENT ENCOUNTERS
                  </Text>
                  {cachedList.map((item) => (
                    <Box
                      key={item.encounterNo}
                      onClick={() => {
                        setSearchQuery(item.encounterNo);
                        triggerSearch(item.encounterNo);
                        setPopoverOpened(false);
                      }}
                      style={{
                        cursor: "pointer",
                        borderRadius: "var(--mantine-radius-sm)",
                        padding: "6px 8px",
                      }}
                      bg="transparent"
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.backgroundColor =
                          "var(--mantine-color-default-hover)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.backgroundColor = "transparent")
                      }
                    >
                      <Group
                        justify="space-between"
                        align="center"
                        wrap="nowrap"
                      >
                        <Box style={{ overflow: "hidden" }}>
                          <Text size="xs" fw={700} c="orange" truncate>
                            {item.encounterNo}
                          </Text>
                          <Text size="xxs" c="dimmed" truncate>
                            {item.patientName}
                          </Text>
                        </Box>
                        <Text size="xxs" c="dimmed">
                          {new Date(item.cachedAt).toLocaleDateString()}
                        </Text>
                      </Group>
                    </Box>
                  ))}
                </Stack>
              )}
            </Popover.Dropdown>
          </Popover>

          <Button
            onClick={() => triggerSearch()}
            color="orange"
            loading={loading}
            size="xs"
            fz={11}
          >
            Search
          </Button>

          <Button
            onClick={handlePasteAndLoad}
            color="orange"
            variant="outline"
            loading={loading}
            size="xs"
            fz={11}
          >
            paste & load
          </Button>

          <Tooltip label="Swap Color Theme" openDelay={0} closeDelay={0}>
            <ActionIcon
              onClick={toggleColorScheme}
              variant="subtle"
              color="gray"
              size="sm"
            >
              {colorScheme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </ActionIcon>
          </Tooltip>

          <Tooltip label="Manage Local Cache" openDelay={0} closeDelay={0}>
            <ActionIcon
              onClick={() => setShowSettings(true)}
              variant="subtle"
              color="gray"
              size="sm"
            >
              <Settings size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
    );
  }

  function renderPlaceholder() {
    return (
      <Center flex={1} h="100%">
        <Stack align="center" gap="md">
          <Database size={36} color="gray" style={{ opacity: 0.3 }} />
          <Text size="sm" c="dimmed" fw={700}>
            Enter an encounter number above to get started.
          </Text>
        </Stack>
      </Center>
    );
  }

  function renderDiagnoses() {
    if (!encounterData) return null;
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

        {encounterData.diagnoses?.length === 0 ? (
          <Text size="xs" c="dimmed">
            No Active Diagnoses recorded.
          </Text>
        ) : (
          <Table verticalSpacing="xs" highlightOnHover fz="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th style={{ width: 60 }}>Type</Table.Th>
                <Table.Th>Description</Table.Th>
                <Table.Th ta="right">ICD-10</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {encounterData.diagnoses.map((diag: any, idx: number) => {
                const isPrimary = diag.type === "Primary";
                return (
                  <Table.Tr key={diag.code + idx}>
                    <Table.Td>
                      <Badge
                        size="xs"
                        color={isPrimary ? "orange" : "gray"}
                        variant="light"
                      >
                        {isPrimary ? "pdx" : "sdx"}
                      </Badge>
                    </Table.Td>
                    <Table.Td fw={700} c="text" style={{ fontSize: "11.5px" }}>
                      {diag.desc}
                    </Table.Td>
                    <Table.Td
                      ta="right"
                      style={{
                        fontFamily: "var(--mantine-font-family-monospace)",
                      }}
                    >
                      {diag.code}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        )}
      </Card>
    );
  }

  function renderResults() {
    if (!encounterData) return null;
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
            {encounterData.attachments?.length || 0}
          </Badge>
        </Group>

        {encounterData.attachments?.length === 0 ? (
          <Text size="xs" c="dimmed">
            No result documents recorded.
          </Text>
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
                  <Table.Td style={{ whiteSpace: "nowrap" }}>
                    {item.reportedDate}
                  </Table.Td>
                  <Table.Td fw={600} style={{ wordBreak: "break-all" }}>
                    {item.name}
                  </Table.Td>
                  <Table.Td ta="right">
                    {item.downloadUrl ? (
                      <Tooltip
                        label="Open report document"
                        openDelay={0}
                        closeDelay={0}
                      >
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
                    ) : (
                      "-"
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Card>
    );
  }

  function renderVisits() {
    if (!encounterData) return null;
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
            {encounterData.visits?.length || 0}
          </Badge>
        </Group>

        {encounterData.visits?.length === 0 ? (
          <Text size="xs" c="dimmed">
            No historic visits found.
          </Text>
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
        )}
      </Card>
    );
  }

  return (
    <>
      <AppShell
        header={{ height: 46 }}
        styles={{ main: { backgroundColor: "var(--mantine-color-body)" } }}
      >
        <AppShellHeader
          style={{ borderBottom: "1px solid var(--mantine-color-border)" }}
          bg="var(--mantine-color-body)"
          zIndex={100}
          p={0}
        >
          {renderHeader()}
        </AppShellHeader>
        <AppShellMain
          h="calc(100dvh - 46px)"
          display="flex"
          style={{ overflow: "hidden", flexDirection: "column" }}
        >
          {!encounterData ? (
            renderPlaceholder()
          ) : (
            <Flex h="100%" w="100%" gap={0} align="stretch">
              <Box
                w="50%"
                h="100%"
                display="flex"
                style={{
                  borderRight: "1px solid var(--mantine-color-border)",
                  flexDirection: "column",
                  overflow: "hidden",
                }}
              >
                <ClinicalSummary
                  encounterData={encounterData}
                  getSummaryPdfUrl={ehrService.getSummaryPdfUrl}
                  openPdfInNewTab={openPdfInNewTab}
                />
              </Box>
              <Box
                w="50%"
                h="100%"
                display="flex"
                style={{ flexDirection: "column", overflow: "hidden" }}
              >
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

      <SettingsModal
        opened={showSettings}
        onClose={() => setShowSettings(false)}
        cachedList={cachedList}
        onClearAll={handleClearDbCache}
        onDeleteRecord={handleRemoveCacheItem}
      />
    </>
  );
}
