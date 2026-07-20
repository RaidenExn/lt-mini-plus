import { useEffect, useRef, useState } from "react";
import {
  AppShell,
  AppShellHeader,
  AppShellMain,
  Group,
  Text,
  TextInput,
  Button,
  ActionIcon,
  Box,
  Tooltip,
  ScrollArea,
  Stack,
  Center,
  Popover,
  useMantineColorScheme,
  Flex,
  Divider,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Settings,
  Sun,
  Moon,
  Database,
  RefreshCw,
  Clipboard,
} from "lucide-react";

import { dbService } from "./services/BrowserDbService";
import { ehrService } from "./services/EhrService";
import { ClinicalSummary } from "./components/ClinicalSummary";
import { SettingsModal } from "./components/SettingsModal";
import { ActiveDiagnoses } from "./components/ActiveDiagnoses";
import { LabResults } from "./components/LabResults";
import { VisitsTimeline } from "./components/VisitsTimeline";
import { useAppStore } from "./store/useAppStore";

const fetchEncounter = async (query: string) => {
  const normalizedQuery = query.trim().toUpperCase();
  if (!normalizedQuery) return null;

  // Check local IndexedDB cache first
  const cached = await dbService.getEncounter(normalizedQuery);
  if (cached) {
    return {
      bundle: cached.data,
      isCached: true,
      sizeBytes: cached.sizeBytes,
    };
  }

  // Fetch live from EHR
  const searchResult = await ehrService.searchEncounter(normalizedQuery);
  const resolvedRow = searchResult.selected;
  const bundle = await ehrService.loadEncounterBundle(resolvedRow);

  const patientName = resolvedRow.patient_name || "Anonymous";
  const canonicalId = String(
    resolvedRow.display_encounter_configno || normalizedQuery,
  ).toUpperCase();

  // Store in IndexedDB
  const sizeBytes = await dbService.storeEncounter(
    canonicalId,
    patientName,
    bundle,
  );

  return {
    bundle,
    isCached: false,
    sizeBytes,
  };
};

export default function App() {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const queryClient = useQueryClient();

  const {
    searchQuery,
    setSearchQuery,
    popoverOpened,
    setPopoverOpened,
    setShowSettings,
    cachedList,
    loadCachedList,
  } = useAppStore();

  const [activeEncounterNo, setActiveEncounterNo] = useState("");
  const lastNotifiedEncounter = useRef<string | null>(null);

  // TanStack Query for remote/cached state
  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ["encounter", activeEncounterNo],
    queryFn: () => fetchEncounter(activeEncounterNo),
    enabled: !!activeEncounterNo,
    staleTime: Infinity, // Avoid auto-refetch unless requested
  });

  const encounterData = data?.bundle || null;

  // Initialize and load last session
  useEffect(() => {
    document.title = `lt-mini v${__APP_VERSION__}`;
    const initApp = async () => {
      await loadCachedList();
      const list = useAppStore.getState().cachedList;
      if (list.length > 0) {
        const sorted = [...list].sort(
          (a, b) =>
            new Date(b.cachedAt).getTime() - new Date(a.cachedAt).getTime(),
        );
        const latest = sorted[0];
        setSearchQuery(latest.encounterNo);
        setActiveEncounterNo(latest.encounterNo);
      }
    };
    initApp();
  }, [loadCachedList, setSearchQuery]);

  // Reactive side-effects when search results resolve
  useEffect(() => {
    if (!data) return;

    const encId = activeEncounterNo;
    if (lastNotifiedEncounter.current === encId) return;
    lastNotifiedEncounter.current = encId;

    loadCachedList();

    if (data.isCached) {
      notifications.show({
        title: "Cache Hit (Gzip IndexedDB)",
        message: `Loaded record for ${encId} instantly (0ms retrieval / ${formatBytes(data.sizeBytes)}).`,
        color: "green",
        icon: <Database size={16} />,
      });
    } else {
      notifications.show({
        title: "Success",
        message: `Loaded real-time bundle from EHR. Cached compressed (${formatBytes(data.sizeBytes)}).`,
        color: "green",
        icon: <Database size={16} />,
      });
    }
  }, [data, activeEncounterNo, loadCachedList]);

  // Live query fetching loading toast
  useEffect(() => {
    if (isFetching && !data) {
      notifications.show({
        id: "ehr-fetch-toast",
        title: "Querying EHR Server",
        message: `Performing live Nursing search for "${activeEncounterNo}"...`,
        loading: true,
        autoClose: false,
      });
    } else if (!isFetching) {
      notifications.hide("ehr-fetch-toast");
    }
  }, [isFetching, activeEncounterNo, data]);

  // Error notifications
  useEffect(() => {
    if (error) {
      notifications.show({
        id: "ehr-fetch-toast",
        title: "Fetch Error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to fetch encounter data.",
        color: "red",
        autoClose: 5000,
      });
    }
  }, [error]);

  const triggerSearch = (queryToSearch?: string) => {
    const query = (queryToSearch || searchQuery).trim();
    if (!query) {
      notifications.show({
        title: "Search Query Empty",
        message: "Please enter a valid encounter number.",
        color: "yellow",
      });
      return;
    }
    setSearchQuery(query);
    setActiveEncounterNo(query);
  };

  const handleForceRefresh = async () => {
    const query = searchQuery.trim();
    if (!query) return;

    // Remove from local IndexedDB cache first
    await dbService.removeEncounter(query);
    await loadCachedList();

    // Reset current notified state so notification fires again
    lastNotifiedEncounter.current = null;

    // Reset query client cache and refetch
    queryClient.invalidateQueries({ queryKey: ["encounter", query] });
    setActiveEncounterNo(query);
  };

  const handlePasteAndLoad = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleanText = text.trim();
      if (cleanText) {
        setSearchQuery(cleanText);
        triggerSearch(cleanText);
      } else {
        notifications.show({
          title: "Clipboard Empty",
          message: "No readable text in clipboard.",
          color: "yellow",
        });
      }
    } catch {
      notifications.show({
        title: "Clipboard Access Denied",
        message: "Could not read clipboard. Please check browser permissions.",
        color: "red",
      });
    }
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
            onClick={handleForceRefresh}
            color="orange"
            variant="outline"
            loading={isLoading || isFetching}
            size="xs"
            px={{ base: 6, sm: "xs" }}
            title="Force Refresh"
          >
            <Flex gap={4} align="center" wrap="nowrap">
              <RefreshCw size={13} />
              <Box visibleFrom="sm">force refresh</Box>
            </Flex>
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
                w={{ base: 120, xs: 150, sm: 200 }}
                disabled={isLoading || isFetching}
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
            loading={isLoading || isFetching}
            size="xs"
            px={{ base: 6, sm: "xs" }}
            title="Search"
          >
            <Flex gap={4} align="center" wrap="nowrap">
              <Search size={13} />
              <Box visibleFrom="xs">Search</Box>
            </Flex>
          </Button>

          <Button
            onClick={handlePasteAndLoad}
            color="orange"
            variant="outline"
            loading={isLoading || isFetching}
            size="xs"
            px={{ base: 6, sm: "xs" }}
            title="Paste & Load"
          >
            <Flex gap={4} align="center" wrap="nowrap">
              <Clipboard size={13} />
              <Box visibleFrom="sm">paste & load</Box>
            </Flex>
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
          {encounterData && (
            <Box
              hiddenFrom="sm"
              px="md"
              py="xs"
              bg="var(--mantine-color-default-hover)"
              style={{
                borderBottom: "1px solid var(--mantine-color-border)",
              }}
            >
              <Group gap="xs" justify="space-between">
                <Text fz="xs" fw={700} c="text" truncate style={{ flex: 1 }}>
                  {encounterData.selected?.patient_name || "-"}
                </Text>
                <Group gap="xs">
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
                </Group>
              </Group>
            </Box>
          )}

          {!encounterData ? (
            renderPlaceholder()
          ) : (
            <Flex
              h="100%"
              w="100%"
              gap={0}
              align="stretch"
              direction={{ base: "column", md: "row" }}
            >
              <Box
                w={{ base: "100%", md: "50%" }}
                h={{ base: "50%", md: "100%" }}
                display="flex"
                style={{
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

              <Divider
                orientation="horizontal"
                hiddenFrom="md"
                color="var(--mantine-color-border)"
              />
              <Divider
                orientation="vertical"
                visibleFrom="md"
                color="var(--mantine-color-border)"
              />

              <Box
                w={{ base: "100%", md: "50%" }}
                h={{ base: "50%", md: "100%" }}
                display="flex"
                style={{ flexDirection: "column", overflow: "hidden" }}
              >
                <ScrollArea h="100%" p="md">
                  <Stack gap="md" pb="md">
                    <ActiveDiagnoses diagnoses={encounterData.diagnoses} />
                    <LabResults
                      attachments={encounterData.attachments}
                      openPdfInNewTab={openPdfInNewTab}
                    />
                    <VisitsTimeline visits={encounterData.visits} />
                  </Stack>
                </ScrollArea>
              </Box>
            </Flex>
          )}
        </AppShellMain>
      </AppShell>

      <SettingsModal />
    </>
  );
}
