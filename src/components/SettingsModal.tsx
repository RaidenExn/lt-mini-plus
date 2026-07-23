import { useMemo } from "react";
import {
  Modal,
  Group,
  Text,
  Button,
  Stack,
  Table,
  Badge,
  ScrollArea,
  Center,
  ActionIcon,
  Tooltip,
  Tabs,
  Switch,
  UnstyledButton,
  Box,
} from "@mantine/core";
import { Database, Trash2, Settings, Palette, Check } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { showToast } from "../utils/toast";

const ACCENT_COLORS = [
  { name: "Orange", value: "orange" },
  { name: "Blue", value: "blue" },
  { name: "Teal", value: "teal" },
  { name: "Green", value: "green" },
  { name: "Violet", value: "violet" },
  { name: "Cyan", value: "cyan" },
  { name: "Red", value: "red" },
  { name: "Indigo", value: "indigo" },
];

export function SettingsModal() {
  const showSettings = useAppStore((state: any) => state.showSettings);
  const setShowSettings = useAppStore((state: any) => state.setShowSettings);
  const cachedList = useAppStore((state: any) => state.cachedList);
  const removeCachedItem = useAppStore((state: any) => state.removeCachedItem);
  const clearAllCache = useAppStore((state: any) => state.clearAllCache);
  const primaryColor = useAppStore((state: any) => state.primaryColor);
  const setPrimaryColor = useAppStore((state: any) => state.setPrimaryColor);
  const showLogsTab = useAppStore((state: any) => state.showLogsTab);
  const setShowLogsTab = useAppStore((state: any) => state.setShowLogsTab);

  const totalCacheBytes = useMemo(() => {
    return cachedList.reduce((sum: number, item: any) => sum + (item.sizeBytes || 0), 0);
  }, [cachedList]);

  const formatSize = (bytes: number) => {
    if (!bytes || bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleClearAll = async () => {
    if (
      window.confirm(
        "Are you sure you want to clear all local database cache?",
      )
    ) {
      await clearAllCache();
      showToast({
        title: "Database Cache Cleared",
        message: "All cached items deleted.",
        tone: "error",
      });
    }
  };

  const handleDeleteRecord = async (eNo: string) => {
    await removeCachedItem(eNo);
    showToast({
      title: "Cached Item Removed",
      message: `${eNo} deleted.`,
      tone: "info",
    });
  };

  return (
    <Modal
      opened={showSettings}
      onClose={() => setShowSettings(false)}
      title={
        <Group gap="xs">
          <Settings size={15} color={`var(--mantine-color-${primaryColor}-filled)`} />
          <Text fw={800} fz="xs">
            PORTAL SETTINGS
          </Text>
        </Group>
      }
      size="md"
      radius="md"
      centered
      zIndex={2000}
      withinPortal
      styles={{
        header: {
          padding: "10px 16px",
          borderBottom: "1px solid var(--mantine-color-border)",
        },
        body: {
          padding: "12px 16px",
        },
      }}
    >
      <Tabs defaultValue="storage" color={primaryColor} variant="outline" keepMounted={true}>
        <Tabs.List mb="xs">
          <Tabs.Tab
            value="storage"
            leftSection={<Database size={13} />}
            style={{ fontSize: "11px", fontWeight: 700 }}
          >
            STORAGE
          </Tabs.Tab>
          <Tabs.Tab
            value="appearance"
            leftSection={<Palette size={13} />}
            style={{ fontSize: "11px", fontWeight: 700 }}
          >
            APPEARANCE
          </Tabs.Tab>
        </Tabs.List>

        {/* Tab 1: Storage */}
        <Tabs.Panel value="storage">
          <Box h={250}>
            <Stack gap="xs" pt="4px" h="100%">
              <Group justify="space-between" align="center">
                <Group gap="xs">
                  <Text size="xs" fw={700} c="dimmed">
                    STORAGE USED:
                  </Text>
                  <Badge color={primaryColor} variant="light" size="sm" radius="sm">
                    {formatSize(totalCacheBytes)}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    ({cachedList.length} items)
                  </Text>
                </Group>

                <Button
                  color="red"
                  variant="subtle"
                  size="xs"
                  h={24}
                  px={8}
                  fz={11}
                  leftSection={<Trash2 size={12} />}
                  onClick={handleClearAll}
                  disabled={cachedList.length === 0}
                >
                  Clear All
                </Button>
              </Group>

              <ScrollArea h={200} offsetScrollbars={false}>
                {cachedList.length === 0 ? (
                  <Center h={170}>
                    <Text size="xs" c="dimmed">
                      No cached encounters.
                    </Text>
                  </Center>
                ) : (
                  <Table horizontalSpacing="xs" verticalSpacing={4}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th style={{ fontSize: "10.5px", paddingBottom: 4 }}>ENCOUNTER</Table.Th>
                        <Table.Th style={{ fontSize: "10.5px", paddingBottom: 4 }}>PATIENT</Table.Th>
                        <Table.Th style={{ fontSize: "10.5px", paddingBottom: 4 }}>SIZE</Table.Th>
                        <Table.Th style={{ fontSize: "10.5px", paddingBottom: 4 }}></Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {cachedList.map((row: any) => (
                        <Table.Tr key={row.encounterNo}>
                          <Table.Td style={{ padding: "4px 8px" }}>
                            <Text fz="xs" fw={700} c={primaryColor}>
                              {row.encounterNo}
                            </Text>
                          </Table.Td>
                          <Table.Td style={{ padding: "4px 8px" }}>
                            <Text fz="xs" fw={600} truncate style={{ maxWidth: 160 }}>
                              {row.patientName || "-"}
                            </Text>
                          </Table.Td>
                          <Table.Td style={{ padding: "4px 8px" }}>
                            <Text fz="10.5px" c="dimmed">
                              {formatSize(row.sizeBytes)}
                            </Text>
                          </Table.Td>
                          <Table.Td style={{ padding: "4px 8px", textAlign: "right" }}>
                            <Tooltip label="Delete item" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                color="red"
                                onClick={() => handleDeleteRecord(row.encounterNo)}
                              >
                                <Trash2 size={12} />
                              </ActionIcon>
                            </Tooltip>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}
              </ScrollArea>
            </Stack>
          </Box>
        </Tabs.Panel>

        {/* Tab 2: Appearance */}
        <Tabs.Panel value="appearance">
          <Box h={250} pt="4px">
            <Stack gap="md">
              <Stack gap="xs">
                <Text size="xs" fw={800} c="dimmed">
                  ACCENT COLOR PALETTE
                </Text>
                <Group gap="xs">
                  {ACCENT_COLORS.map((c) => {
                    const isSelected = primaryColor === c.value;
                    return (
                      <Tooltip key={c.value} label={c.name} openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
                        <UnstyledButton
                          onClick={() => setPrimaryColor(c.value)}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            backgroundColor: `var(--mantine-color-${c.value}-filled)`,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            border: isSelected
                              ? "2px solid var(--mantine-color-text)"
                              : "2px solid transparent",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                          }}
                        >
                          {isSelected && <Check size={14} color="var(--mantine-color-white)" strokeWidth={3} />}
                        </UnstyledButton>
                      </Tooltip>
                    );
                  })}
                </Group>
              </Stack>

              <Stack gap="xs">
                <Text size="xs" fw={800} c="dimmed">
                  NAVIGATION FEATURES
                </Text>
                <Group justify="space-between" align="center">
                  <Stack gap={1}>
                    <Text size="xs" fw={700}>
                      Enable Logs Tab
                    </Text>
                    <Text size="10.5px" c="dimmed">
                      Show system log trace tab in main navigation bar
                    </Text>
                  </Stack>
                  <Switch
                    checked={showLogsTab}
                    onChange={(e) => setShowLogsTab(e.currentTarget.checked)}
                    color={primaryColor}
                    size="xs"
                  />
                </Group>
              </Stack>
            </Stack>
          </Box>
        </Tabs.Panel>
      </Tabs>
    </Modal>
  );
}
