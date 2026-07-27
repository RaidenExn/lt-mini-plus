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
  UnstyledButton,
  Slider,
  Box,
} from "@mantine/core";
import { Database, Trash2, Settings, Palette, Check } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { useThemeStore, ACCENT_COLORS, MantineTokenSize } from "../theme";
import { showToast } from "../utils/toast";

const TOKEN_LIST: MantineTokenSize[] = ["xs", "sm", "md", "lg"];
const tokenToIndex = (token: MantineTokenSize): number =>
  Math.max(0, TOKEN_LIST.indexOf(token));
const indexToToken = (idx: number): MantineTokenSize => TOKEN_LIST[idx] || "sm";
const SLIDER_MARKS = [
  { value: 0, label: "XS" },
  { value: 1, label: "SM" },
  { value: 2, label: "MD" },
  { value: 3, label: "LG" },
];

interface TokenSliderProps {
  label: string;
  value: MantineTokenSize;
  onChange: (val: MantineTokenSize) => void;
  color: string;
}

function TokenSlider({ label, value, onChange, color }: TokenSliderProps) {
  return (
    <Box pb="xs">
      <Group justify="space-between" align="center" mb="xs">
        <Text size="xs" fw={700}>
          {label}
        </Text>
        <Badge color={color} size="xs" variant="light" radius="xs" fw={800}>
          {value.toUpperCase()}
        </Badge>
      </Group>
      <Box px="xs" pb="xs">
        <Slider
          min={0}
          max={3}
          step={1}
          value={tokenToIndex(value)}
          onChange={(val) => onChange(indexToToken(val))}
          marks={SLIDER_MARKS}
          label={(val) => ["XS", "SM", "MD", "LG"][val] || ""}
          color={color}
          size="xs"
          thumbSize={16}
          styles={{
            markLabel: { fontSize: "9.5px", fontWeight: 700, marginTop: 4 },
          }}
        />
      </Box>
    </Box>
  );
}

export function SettingsModal() {
  const showSettings = useAppStore((state: any) => state.showSettings);
  const setShowSettings = useAppStore((state: any) => state.setShowSettings);
  const cachedList = useAppStore((state: any) => state.cachedList);
  const removeCachedItem = useAppStore((state: any) => state.removeCachedItem);
  const clearAllCache = useAppStore((state: any) => state.clearAllCache);

  const primaryColor = useThemeStore((state) => state.primaryColor);
  const setPrimaryColor = useThemeStore((state) => state.setPrimaryColor);
  const radius = useThemeStore((state) => state.radius);
  const setRadius = useThemeStore((state) => state.setRadius);
  const fontSize = useThemeStore((state) => state.fontSize);
  const setFontSize = useThemeStore((state) => state.setFontSize);
  const density = useThemeStore((state) => state.density);
  const setDensity = useThemeStore((state) => state.setDensity);

  const totalCacheBytes = useMemo(() => {
    return cachedList.reduce(
      (sum: number, item: any) => sum + (item.sizeBytes || 0),
      0,
    );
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
      window.confirm("Are you sure you want to clear all local database cache?")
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
          <Settings
            size={15}
            color={`var(--mantine-color-${primaryColor}-filled)`}
          />
          <Text fw={800} fz="xs" style={{ letterSpacing: "0.04em" }}>
            PORTAL SETTINGS
          </Text>
        </Group>
      }
      size="md"
      radius={radius}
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
      <Tabs
        defaultValue="storage"
        color={primaryColor}
        variant="outline"
        keepMounted={true}
        styles={{
          tab: {
            padding: "5px 14px",
            fontSize: "11.5px",
            fontWeight: 800,
            letterSpacing: "0.04em",
            height: "32px",
          },
          list: { borderBottom: "none" },
        }}
      >
        <Tabs.List mb="sm">
          <Tabs.Tab
            value="storage"
            leftSection={
              <Database
                size={13}
                color={`var(--mantine-color-${primaryColor}-filled)`}
              />
            }
          >
            STORAGE
          </Tabs.Tab>
          <Tabs.Tab
            value="appearance"
            leftSection={
              <Palette
                size={13}
                color={`var(--mantine-color-${primaryColor}-filled)`}
              />
            }
          >
            APPEARANCE
          </Tabs.Tab>
        </Tabs.List>

        {/* Tab 1: Storage */}
        <Tabs.Panel value="storage">
          <Box mih={280}>
            <Stack gap="xs" pt="4px">
              <Group justify="space-between" align="center">
                <Group gap="xs">
                  <Text size="xs" fw={700} c="dimmed">
                    STORAGE USED:
                  </Text>
                  <Badge
                    color={primaryColor}
                    variant="light"
                    size="sm"
                    radius="sm"
                  >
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

              <ScrollArea h={220} offsetScrollbars={false}>
                {cachedList.length === 0 ? (
                  <Center h={190}>
                    <Text size="xs" c="dimmed">
                      No cached encounters.
                    </Text>
                  </Center>
                ) : (
                  <Table
                    verticalSpacing="xs"
                    horizontalSpacing="xs"
                    withColumnBorders
                    highlightOnHover
                  >
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th
                          style={{ fontSize: "10.5px", paddingBottom: 4 }}
                        >
                          ENCOUNTER
                        </Table.Th>
                        <Table.Th
                          style={{ fontSize: "10.5px", paddingBottom: 4 }}
                        >
                          PATIENT
                        </Table.Th>
                        <Table.Th
                          style={{ fontSize: "10.5px", paddingBottom: 4 }}
                        >
                          SIZE
                        </Table.Th>
                        <Table.Th
                          style={{ fontSize: "10.5px", paddingBottom: 4 }}
                        ></Table.Th>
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
                            <Text
                              fz="xs"
                              fw={600}
                              truncate
                              style={{ maxWidth: 160 }}
                            >
                              {row.patientName || "-"}
                            </Text>
                          </Table.Td>
                          <Table.Td style={{ padding: "4px 8px" }}>
                            <Text fz="10.5px" c="dimmed">
                              {formatSize(row.sizeBytes)}
                            </Text>
                          </Table.Td>
                          <Table.Td
                            style={{ padding: "4px 8px", textAlign: "right" }}
                          >
                            <Tooltip
                              label="Delete item"
                              openDelay={0}
                              closeDelay={0}
                              withinPortal
                              zIndex={3000}
                            >
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                color="red"
                                onClick={() =>
                                  handleDeleteRecord(row.encounterNo)
                                }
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
          <Box pt="4px" pb="xs">
            <Stack gap="md">
              <Stack gap="xs">
                <Text
                  size="xs"
                  fw={800}
                  c="dimmed"
                  style={{ letterSpacing: "0.04em" }}
                >
                  ACCENT COLOR PALETTE
                </Text>
                <Group gap="xs">
                  {ACCENT_COLORS.map((c) => {
                    const isSelected = primaryColor === c.value;
                    return (
                      <Tooltip
                        key={c.value}
                        label={c.name}
                        openDelay={0}
                        closeDelay={0}
                        withinPortal
                        zIndex={3000}
                      >
                        <UnstyledButton
                          onClick={() => setPrimaryColor(c.value)}
                          style={{
                            width: 26,
                            height: 26,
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
                          {isSelected && (
                            <Check
                              size={13}
                              color="var(--mantine-color-white)"
                              strokeWidth={3}
                            />
                          )}
                        </UnstyledButton>
                      </Tooltip>
                    );
                  })}
                </Group>
              </Stack>

              <TokenSlider
                label="BORDER RADIUS"
                value={radius}
                onChange={setRadius}
                color={primaryColor}
              />

              <TokenSlider
                label="FONT SIZE SCALE"
                value={fontSize}
                onChange={setFontSize}
                color={primaryColor}
              />

              <TokenSlider
                label="COMPONENT DENSITY"
                value={density}
                onChange={setDensity}
                color={primaryColor}
              />
            </Stack>
          </Box>
        </Tabs.Panel>
      </Tabs>
    </Modal>
  );
}
