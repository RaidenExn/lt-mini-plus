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
  Card,
} from "@mantine/core";
import { showToast, hideToast } from "./utils/toast";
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
import { NavigationTabs } from "./components/NavigationTabs";
import { ActivitiesTable } from "./components/ActivitiesTable";
import { ClaimHistoryTable } from "./components/ClaimHistoryTable";
import { LogsView } from "./components/LogsView";
import { loggerService } from "./services/LoggerService";
import { useAppStore, getTabFromUrl } from "./store/useAppStore";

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
    activeTab,
    setActiveTab,
    primaryColor,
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
    loggerService.init();
    document.title = `lt-mini v${__APP_VERSION__}`;

    const handleRouteChange = () => {
      const tab = getTabFromUrl();
      setActiveTab(tab, true);
    };

    window.addEventListener("popstate", handleRouteChange);
    window.addEventListener("hashchange", handleRouteChange);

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

    return () => {
      window.removeEventListener("popstate", handleRouteChange);
      window.removeEventListener("hashchange", handleRouteChange);
    };
  }, [loadCachedList, setSearchQuery, setActiveTab]);

  // Reactive side-effects when search results resolve
  useEffect(() => {
    if (!data) return;

    const encId = activeEncounterNo;
    if (!encId || lastNotifiedEncounter.current === encId) return;
    lastNotifiedEncounter.current = encId;

    loadCachedList();

    if (data.isCached) {
      showToast({
        id: `encounter-loaded-${encId}`,
        title: "Loaded From Local DB",
        message: `Loaded record for ${encId} instantly (0ms retrieval / ${formatBytes(data.sizeBytes)}).`,
        tone: "ok",
      });
    } else {
      showToast({
        id: `encounter-loaded-${encId}`,
        title: "Success",
        message: `Loaded real-time bundle from EHR. Cached compressed (${formatBytes(data.sizeBytes)}).`,
        tone: "ok",
      });
    }
  }, [data, activeEncounterNo, loadCachedList]);

  // Live query fetching loading toast
  useEffect(() => {
    if (isFetching && !data) {
      showToast({
        id: "ehr-fetch-toast",
        title: "Querying EHR Server",
        message: `Performing live search for "${activeEncounterNo}"...`,
        tone: "loading",
      });
    } else if (!isFetching) {
      hideToast("ehr-fetch-toast");
    }
  }, [isFetching, activeEncounterNo, data]);

  // Error notifications
  useEffect(() => {
    if (error) {
      showToast({
        id: "ehr-fetch-toast",
        title: "Fetch Error",
        message:
          error instanceof Error
            ? error.message
            : "Failed to fetch encounter data.",
        tone: "error",
      });
    }
  }, [error]);

  const triggerSearch = (queryToSearch?: string) => {
    const query = (queryToSearch || searchQuery).trim();
    if (!query) {
      showToast({
        title: "Search Query Empty",
        message: "Please enter a valid encounter number.",
        tone: "warning",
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
        showToast({
          title: "Clipboard Empty",
          message: "No readable text in clipboard.",
          tone: "warning",
        });
      }
    } catch {
      showToast({
        title: "Clipboard Access Denied",
        message: "Could not read clipboard. Please check browser permissions.",
        tone: "error",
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

  function formatTrimmedAge(selected: any): string {
    if (!selected) return "-";

    const rawYrs = Number(selected.age_years ?? selected.years ?? 0);
    if (!isNaN(rawYrs) && rawYrs >= 1) return `${Math.floor(rawYrs)} yr`;

    const rawMths = Number(selected.age_months ?? selected.months ?? 0);
    if (!isNaN(rawMths) && rawMths >= 1) return `${Math.floor(rawMths)} m`;

    const rawDays = Number(selected.age_days ?? selected.days ?? 0);
    if (!isNaN(rawDays) && rawDays >= 1) return `${Math.floor(rawDays)} days`;

    const raw = String(selected.age || "").trim();
    if (raw) {
      const yMatch = raw.match(/(\d+(?:\.\d+)?)\s*(years?|yrs?|y)/i);
      if (yMatch && Number(yMatch[1]) >= 1) return `${Math.floor(Number(yMatch[1]))} yr`;

      const mMatch = raw.match(/(\d+(?:\.\d+)?)\s*(months?|mths?|m)/i);
      if (mMatch && Number(mMatch[1]) >= 1) return `${Math.floor(Number(mMatch[1]))} m`;

      const dMatch = raw.match(/(\d+(?:\.\d+)?)\s*(days?|d)/i);
      if (dMatch && Number(dMatch[1]) >= 1) return `${Math.floor(Number(dMatch[1]))} days`;

      if (/^\d+(?:\.\d+)?$/.test(raw)) return `${Math.floor(Number(raw))} yr`;
      return raw;
    }

    return "-";
  }

  function truncateTwoDots(text: string, maxLen: number): string {
    if (!text || text === "-") return "-";
    if (text.length <= maxLen) return text;
    return text.slice(0, maxLen) + "..";
  }

  function renderHeader() {
    const selected = encounterData?.selected;

    const firstNonEmpty = (list: any[]) => {
      for (const item of list) {
        if (item !== null && item !== undefined && String(item).trim() !== "" && String(item).trim() !== "-") {
          return String(item).trim();
        }
      }
      return "-";
    };

    const patientName = selected?.patient_name || "-";
    const gender = selected?.description || selected?.gender || "-";
    const trimmedAge = formatTrimmedAge(selected);
    const doctor = selected?.phy_name || selected?.physician_name || "-";

    const cardNo = firstNonEmpty([
      selected?.card_no,
      selected?.insurance_policy_id,
      selected?.cardNo,
      selected?.tpa_policy_id,
      selected?.payer_code,
      selected?.submitted_member_id,
      selected?.insurance_card_no,
      selected?.cardno,
      selected?.member_id,
      encounterData?.activities?.[0]?.card_no,
      encounterData?.activities?.[0]?.insurance_policy_id,
      encounterData?.activities?.[0]?.tpa_policy_id,
      encounterData?.activities?.[0]?.patient_insurance_tpa_policy_id,
      encounterData?.visits?.[0]?.card_no,
      encounterData?.visits?.[0]?.insurance_policy_id,
      encounterData?.remittanceHistory?.[0]?.card_no,
    ]);

    const receiver = firstNonEmpty([
      selected?.receiver_name,
      selected?.receiverName,
      selected?.tpa_company_name,
      selected?.tpa_name,
      selected?.receiver,
      encounterData?.activities?.[0]?.receiver_name,
      encounterData?.activities?.[0]?.tpa_company_name,
      encounterData?.visits?.[0]?.receiver_name,
    ]);

    const payer = firstNonEmpty([
      selected?.payer_name,
      selected?.payerName,
      selected?.insurance_company_name,
      selected?.insurance_name,
      selected?.payer,
      selected?.payer_type,
      encounterData?.activities?.[0]?.payer_name,
      encounterData?.activities?.[0]?.insurance_company_name,
      encounterData?.visits?.[0]?.payer_name,
      encounterData?.visits?.[0]?.payer_type,
    ]);

    const network = firstNonEmpty([
      selected?.network_name,
      selected?.networkName,
      selected?.ins_plan,
      selected?.ins_plan_code,
      selected?.rate_card_name,
      selected?.network,
      selected?.plan_network_name,
      selected?.policy_name,
      selected?.network_type,
      encounterData?.activities?.[0]?.network_name,
      encounterData?.activities?.[0]?.ins_plan,
      encounterData?.activities?.[0]?.rate_card_name,
      encounterData?.activities?.[0]?.network,
      encounterData?.visits?.[0]?.network_name,
      encounterData?.visits?.[0]?.network,
    ]);

    let encDate = selected?.enc_date || selected?.start_date || selected?.apnt_time || selected?.app_date_time || "-";
    if (encDate && encDate !== "-") {
      const d = new Date(encDate);
      if (!isNaN(d.getTime())) {
        encDate = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
      }
    }

    return (
      <Group justify="space-between" h="100%" px={0} gap={6} wrap="nowrap" style={{ width: "100%" }}>
        {encounterData ? (
          <Card
            withBorder
            radius="md"
            px="xs"
            py={4}
            style={{
              flex: 1,
              minWidth: 0,
            }}
          >
            <Group
              gap={6}
              align="center"
              wrap="nowrap"
              justify="space-between"
              style={{
                width: "100%",
                overflow: "hidden",
              }}
            >
              {/* Patient Name - Full text, flexShrink 0 */}
              <Tooltip label={`Patient: ${patientName}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Text size="xs" fw={500} style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                  {patientName}
                </Text>
              </Tooltip>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Gender */}
              <Text size="xs" fw={400} c="orange" style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                {gender}
              </Text>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Age - Integer */}
              <Text size="xs" fw={400} style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                {trimmedAge}
              </Text>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Doctor - Auto expands, shrinks gracefully */}
              <Tooltip label={`Doctor: ${doctor}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Text
                  size="xs"
                  fw={400}
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    flexShrink: 1,
                    minWidth: 0,
                  }}
                >
                  {doctor}
                </Text>
              </Tooltip>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Card Number - FULL SIZE WITHOUT REDUCTION */}
              <Tooltip label={`Card Number: ${cardNo}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Text size="xs" fw={500} style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                  {cardNo}
                </Text>
              </Tooltip>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Receiver (First) - Auto expands, shrinks gracefully */}
              <Tooltip label={`Receiver: ${receiver}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Text
                  size="xs"
                  fw={400}
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    flexShrink: 1,
                    minWidth: 0,
                  }}
                >
                  {receiver}
                </Text>
              </Tooltip>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Payer (Second) - Auto expands, shrinks gracefully */}
              <Tooltip label={`Payer: ${payer}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Text
                  size="xs"
                  fw={400}
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    flexShrink: 1,
                    minWidth: 0,
                  }}
                >
                  {payer}
                </Text>
              </Tooltip>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Network - Auto expands, shrinks gracefully */}
              <Tooltip label={`Network: ${network}`} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                <Text
                  size="xs"
                  fw={400}
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    flexShrink: 1,
                    minWidth: 0,
                  }}
                >
                  {network}
                </Text>
              </Tooltip>

              <Text size="xs" c="dimmed" style={{ opacity: 0.4, flexShrink: 0 }}>|</Text>

              {/* Encounter Date */}
              <Text size="xs" fw={400} style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                {encDate}
              </Text>
            </Group>
          </Card>
        ) : (
          <Box style={{ flex: 1 }} />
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
            position="bottom-start"
            radius="md"
            shadow="md"
            withinPortal={true}
            zIndex={3000}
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
                leftSection={<Search size={13} color="var(--mantine-color-dimmed)" />}
                size="xs"
                w={{ base: 120, xs: 150, sm: 200 }}
                disabled={isLoading || isFetching}
              />
            </Popover.Target>
            <Popover.Dropdown p={4}>
              {cachedList.length === 0 ? (
                <Text size="xs" p="xs" c="dimmed" ta="center">
                  No recent encounters
                </Text>
              ) : (
                <Stack gap={2} style={{ maxHeight: 200, overflowY: "auto" }}>
                  {cachedList.map((item: any) => (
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
                        padding: "5px 10px",
                        transition: "background-color 0.1s ease",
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
                      <Text
                        size="xs"
                        fw={700}
                        c={primaryColor}
                      >
                        {item.encounterNo}
                      </Text>
                    </Box>
                  ))}
                </Stack>
              )}
            </Popover.Dropdown>
          </Popover>

          <Button
            onClick={() => triggerSearch()}
            color={primaryColor}
            loading={isLoading || isFetching}
            size="xs"
            px={{ base: 6, sm: "xs" }}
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
        header={{ height: 80 }}
        styles={{ main: { backgroundColor: "var(--mantine-color-body)" } }}
      >
        <AppShellHeader
          style={{ borderBottom: "1px solid var(--mantine-color-border)", pointerEvents: "auto" }}
          bg="var(--mantine-color-body)"
          zIndex={1000}
          p={0}
        >
          <Flex direction="column" h="100%">
            <Box h={42} px="md" style={{ borderBottom: "1px solid var(--mantine-color-border)" }}>
              {renderHeader()}
            </Box>
            <Box h={38}>
              <NavigationTabs />
            </Box>
          </Flex>
        </AppShellHeader>
        <AppShellMain
          h="calc(100dvh - 80px)"
          display="flex"
          style={{ overflow: "hidden", flexDirection: "column" }}
        >

          {activeTab === "logs" ? (
            <Box p="md" style={{ flex: 1, overflow: "hidden" }}>
              <LogsView />
            </Box>
          ) : !encounterData ? (
            renderPlaceholder()
          ) : activeTab === "activities" ? (
            <Box p="md" style={{ flex: 1, overflowY: "auto" }}>
              <ActivitiesTable activities={encounterData.activities} />
              <ClaimHistoryTable claimHistory={encounterData.remittanceHistory} />
            </Box>
          ) : (
            <Flex
              h="100%"
              w="100%"
              gap="md"
              p="md"
              align="stretch"
              direction={{ base: "column", md: "row" }}
              style={{ boxSizing: "border-box" }}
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

              <Box
                w={{ base: "100%", md: "50%" }}
                h={{ base: "50%", md: "100%" }}
                display="flex"
                style={{ flexDirection: "column", overflow: "hidden" }}
              >
                <ScrollArea h="100%" type="auto">
                  <Stack gap="md" pb="xs">
                    <ActiveDiagnoses diagnoses={encounterData.diagnoses} />
                    <LabResults
                      attachments={encounterData.attachments}
                      openPdfInNewTab={openPdfInNewTab}
                    />
                    <VisitsTimeline
                      visits={encounterData.visits}
                      currentEncounter={activeEncounterNo}
                    />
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
