import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {
  AppShell,
  AppShellHeader,
  AppShellMain,
  Text,
  Box,
  ScrollArea,
  Stack,
  Center,
  Flex,
  Group,
} from "@mantine/core";
import { showToast } from "./utils/toast";
import { formatBytes } from "./utils/formatters";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Database } from "lucide-react";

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
import { RemarksAndResubmissionsCard } from "./components/RemarksAndResubmissionsCard";
import { PatientBanner } from "./components/PatientBanner";
import { HeaderSearchBar } from "./components/HeaderSearchBar";
import { loggerService } from "./services/LoggerService";
import { useAppStore, getTabFromUrl } from "./store/useAppStore";
import { useThemeStore } from "./theme";

const LogsView = lazy(() =>
  import("./components/LogsView").then((m) => ({ default: m.LogsView })),
);

const fetchEncounter = async (query: string) => {
  const normalizedQuery = query.trim().toUpperCase();
  if (!normalizedQuery) return null;

  const startTime = performance.now();

  const cached = await dbService.getEncounter(normalizedQuery);
  if (cached) {
    const durationMs = Math.round(performance.now() - startTime);
    return {
      bundle: cached.data,
      isCached: true,
      sizeBytes: cached.sizeBytes,
      durationMs,
    };
  }

  const searchResult = await ehrService.searchEncounter(normalizedQuery);
  const resolvedRow = searchResult.selected;
  const bundle = await ehrService.loadEncounterBundle(resolvedRow);

  const patientName = resolvedRow.patient_name || "Anonymous";
  const canonicalId = String(
    resolvedRow.display_encounter_configno || normalizedQuery,
  ).toUpperCase();

  const sizeBytes = await dbService.storeEncounter(
    canonicalId,
    patientName,
    bundle,
  );
  const durationMs = Math.round(performance.now() - startTime);

  return {
    bundle,
    isCached: false,
    sizeBytes,
    durationMs,
  };
};

export default function App() {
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
  } = useAppStore();
  const primaryColor = useThemeStore((state) => state.primaryColor);

  const [activeEncounterNo, setActiveEncounterNo] = useState("");
  const lastNotifiedEncounter = useRef<string | null>(null);

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ["encounter", activeEncounterNo],
    queryFn: () => fetchEncounter(activeEncounterNo),
    enabled: !!activeEncounterNo,
    staleTime: Infinity,
  });

  const encounterData = data?.bundle || null;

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
      ehrService.warmupConnection();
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

  useEffect(() => {
    if (!data) return;

    const encId = activeEncounterNo;
    if (!encId || lastNotifiedEncounter.current === encId) return;
    lastNotifiedEncounter.current = encId;

    loadCachedList();

    const formattedTime =
      data.durationMs >= 1000
        ? `${(data.durationMs / 1000).toFixed(2)}s`
        : `${data.durationMs}ms`;

    if (data.isCached) {
      showToast({
        id: `encounter-loaded-${encId}`,
        title: "Loaded From Local DB",
        message: `Loaded record for ${encId} in ${formattedTime} (${formatBytes(data.sizeBytes)}).`,
        tone: "ok",
      });
    } else {
      showToast({
        id: `encounter-fetched-${encId}`,
        title: "Loaded From EMR Server",
        message: `Fetched record for ${encId} from remote EHR server in ${formattedTime}.`,
        tone: "ok",
      });
    }
  }, [data, activeEncounterNo, loadCachedList]);

  useEffect(() => {
    if (error) {
      const errMsg = (error as Error)?.message || "Failed to fetch encounter";
      showToast({
        title: "Failed to Load Encounter",
        message: errMsg,
        tone: "error",
      });
    }
  }, [error]);

  const triggerSearch = (overrideQuery?: string) => {
    const query = (overrideQuery || searchQuery).trim();
    if (!query) return;
    setActiveEncounterNo(query);
  };

  const handleForceRefresh = async () => {
    const query = searchQuery.trim();
    if (!query) return;

    await dbService.removeEncounter(query);
    await loadCachedList();

    lastNotifiedEncounter.current = null;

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

  const openPdfInNewTab = (url: string) => {
    if (!url) return;
    window.open(url, "_blank");
  };

  return (
    <>
      <AppShell
        header={{ height: 80 }}
        styles={{ main: { backgroundColor: "var(--mantine-color-body)" } }}
      >
        <AppShellHeader
          style={{
            borderBottom: "1px solid var(--mantine-color-border)",
            pointerEvents: "auto",
          }}
          bg="var(--mantine-color-body)"
          zIndex={1000}
          p={0}
        >
          <Flex direction="column" h="100%" justify="center">
            <Box
              h={42}
              px="md"
              style={{
                borderBottom: "1px solid var(--mantine-color-border)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <Group
                justify="space-between"
                align="center"
                h="100%"
                px={0}
                gap={6}
                wrap="nowrap"
                style={{ width: "100%" }}
              >
                <PatientBanner encounterData={encounterData} />
                <HeaderSearchBar
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  popoverOpened={popoverOpened}
                  setPopoverOpened={setPopoverOpened}
                  cachedList={cachedList}
                  triggerSearch={triggerSearch}
                  handleForceRefresh={handleForceRefresh}
                  handlePasteAndLoad={handlePasteAndLoad}
                  isLoading={isLoading}
                  isFetching={isFetching}
                  setShowSettings={setShowSettings}
                  primaryColor={primaryColor}
                />
              </Group>
            </Box>
            <Box
              h={38}
              px="md"
              style={{ display: "flex", alignItems: "center" }}
            >
              <NavigationTabs encounterData={encounterData} />
            </Box>
          </Flex>
        </AppShellHeader>

        <AppShellMain
          h="calc(100dvh - 80px)"
          display="flex"
          style={{
            overflow: "hidden",
            flexDirection: "column",
            position: "relative",
          }}
        >
          {/* Logs Tab View - Lazy Loaded and Shown only when activeTab === 'logs' */}
          <Box
            p="md"
            style={{
              flex: 1,
              overflow: "hidden",
              display: activeTab === "logs" ? "flex" : "none",
              flexDirection: "column",
              height: "100%",
            }}
          >
            <Suspense
              fallback={
                <Center flex={1} h="100%">
                  <Text size="xs" c="dimmed" fw={700}>
                    Loading Logs System...
                  </Text>
                </Center>
              }
            >
              <LogsView />
            </Suspense>
          </Box>

          {/* Empty State when no encounter loaded and not on logs tab */}
          {!encounterData && activeTab !== "logs" ? (
            <Center flex={1} h="100%">
              <Stack align="center" gap="md">
                <Database size={36} color="gray" style={{ opacity: 0.3 }} />
                <Text size="sm" c="dimmed" fw={700}>
                  Enter an encounter number above to get started.
                </Text>
              </Stack>
            </Center>
          ) : (
            <>
              {/* Activities Tab View - Kept mounted in DOM, toggled via display */}
              {encounterData && (
                <Box
                  p="md"
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    display: activeTab === "activities" ? "block" : "none",
                    height: "100%",
                  }}
                >
                  <Stack gap="md">
                    <ActivitiesTable
                      activities={encounterData.activities}
                      claimHistory={encounterData.remittanceHistory}
                    />
                    <RemarksAndResubmissionsCard
                      remarks={encounterData.claimRemarks}
                      resubmissions={encounterData.resubmissionFiles}
                      resubmissionReasons={encounterData.resubmissionReasons}
                      claimHistory={encounterData.remittanceHistory}
                    />
                    <ClaimHistoryTable
                      claimHistory={encounterData.remittanceHistory}
                    />
                  </Stack>
                </Box>
              )}

              {/* Overview Tab View - Kept mounted in DOM, toggled via display */}
              {encounterData && (
                <Flex
                  h="100%"
                  w="100%"
                  gap="md"
                  p="md"
                  align="stretch"
                  direction={{ base: "column", md: "row" }}
                  style={{
                    boxSizing: "border-box",
                    display: activeTab === "overview" ? "flex" : "none",
                  }}
                >
                  <Box
                    w={{ base: "100%", md: "50%" }}
                    h={{ base: "50%", md: "100%" }}
                    display="flex"
                    style={{ flexDirection: "column", overflow: "hidden" }}
                  >
                    <ClinicalSummary
                      encounterData={encounterData}
                      getSummaryPdfUrl={(row) =>
                        ehrService.getSummaryPdfUrl(row)
                      }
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
                          selectedRow={encounterData.selected}
                        />
                        <VisitsTimeline
                          visits={encounterData.visits}
                          currentEncounter={activeEncounterNo}
                          selectedRow={encounterData.selected}
                        />
                      </Stack>
                    </ScrollArea>
                  </Box>
                </Flex>
              )}
            </>
          )}
        </AppShellMain>
      </AppShell>

      <SettingsModal />
    </>
  );
}
