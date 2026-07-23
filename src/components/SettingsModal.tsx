import { useMemo } from "react";
import {
  Modal,
  Paper,
  Group,
  Text,
  Button,
  Stack,
  Table,
  Badge,
  ScrollArea,
  Center,
} from "@mantine/core";
import { Database, Trash2 } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { notifications } from "@mantine/notifications";

export function SettingsModal() {
  const showSettings = useAppStore((state: any) => state.showSettings);
  const setShowSettings = useAppStore((state: any) => state.setShowSettings);
  const cachedList = useAppStore((state: any) => state.cachedList);
  const removeCachedItem = useAppStore((state: any) => state.removeCachedItem);
  const clearAllCache = useAppStore((state: any) => state.clearAllCache);

  const totalCacheBytes = useMemo(() => {
    return cachedList.reduce((sum: number, item: any) => sum + (item.sizeBytes || 0), 0);
  }, [cachedList]);

  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleClearAll = async () => {
    if (
      window.confirm(
        "Are you sure you want to completely clear the local database cache?",
      )
    ) {
      await clearAllCache();
      notifications.show({
        title: "Database Cache Cleared",
        message: "All compressed IndexedDB assets deleted.",
        color: "red",
      });
    }
  };

  const handleDeleteRecord = async (eNo: string) => {
    await removeCachedItem(eNo);
    notifications.show({
      title: "Cached Item Removed",
      message: `${eNo} deleted from local space.`,
      color: "blue",
    });
  };

  return (
    <Modal
      opened={showSettings}
      onClose={() => setShowSettings(false)}
      title={
        <Group gap="xs">
          <Database size={16} color="orange" />
          <Text fw={800} fz="xs">
            DATABASE CACHE CONTROL
          </Text>
        </Group>
      }
      size="lg"
      radius="md"
    >
      <Stack gap="md">
        <Paper
          withBorder
          p="md"
          radius="md"
          style={{
            borderStyle: "dashed",
            backgroundColor: "var(--mantine-color-default-hover)",
          }}
        >
          <Group justify="space-between" align="center">
            <Stack gap={2}>
              <Text size="xs" c="dimmed" fw={700}>
                TOTAL CACHE STORAGE
              </Text>
              <Text size="xl" fw={900} c="orange">
                {formatSize(totalCacheBytes)}
              </Text>
              <Text size="xxs" c="dimmed">
                {cachedList.length} local records compressed in client IndexedDB
                storage.
              </Text>
            </Stack>
            <Button
              color="red"
              variant="outline"
              size="xs"
              leftSection={<Trash2 size={13} />}
              onClick={handleClearAll}
              disabled={cachedList.length === 0}
            >
              Clear All Cache
            </Button>
          </Group>
        </Paper>

        <Text size="xxs" fw={800} c="dimmed">
          CACHED ENCOUNTERS
        </Text>

        <ScrollArea h={250}>
          {cachedList.length === 0 ? (
            <Center h={200}>
              <Text size="xs" c="dimmed">
                No encounters cached in this browser.
              </Text>
            </Center>
          ) : (
            <Table striped highlightOnHover verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ fontSize: "10px" }}>ENCOUNTER NO</Table.Th>
                  <Table.Th style={{ fontSize: "10px" }}>PATIENT</Table.Th>
                  <Table.Th style={{ fontSize: "10px" }}>CACHED DATE</Table.Th>
                  <Table.Th style={{ fontSize: "10px" }}>SIZE</Table.Th>
                  <Table.Th style={{ fontSize: "10px" }}></Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {cachedList.map((row: any) => (
                  <Table.Tr key={row.encounterNo}>
                    <Table.Td>
                      <Badge
                        color="orange"
                        variant="light"
                        size="xs"
                        radius="sm"
                      >
                        {row.encounterNo}
                      </Badge>
                    </Table.Td>
                    <Table.Td style={{ fontSize: "11px", fontWeight: 600 }}>
                      {row.patientName}
                    </Table.Td>
                    <Table.Td
                      style={{
                        fontSize: "11px",
                        color: "var(--mantine-color-dimmed)",
                      }}
                    >
                      {new Date(row.cachedAt).toLocaleString()}
                    </Table.Td>
                    <Table.Td style={{ fontSize: "11px" }}>
                      {formatSize(row.sizeBytes)}
                    </Table.Td>
                    <Table.Td>
                      <Button
                        size="xxs"
                        variant="subtle"
                        color="red"
                        onClick={() => handleDeleteRecord(row.encounterNo)}
                        h={22}
                        px={6}
                      >
                        Delete
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </ScrollArea>
      </Stack>
    </Modal>
  );
}
