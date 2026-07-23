import { Box, Tabs } from "@mantine/core";
import { FileText, Zap } from "lucide-react";
import { useAppStore } from "../store/useAppStore";

export function NavigationTabs() {
  const { activeTab, setActiveTab } = useAppStore();

  return (
    <Box
      px="md"
      bg="var(--mantine-color-body)"
      style={{
        borderBottom: "1px solid var(--mantine-color-border)",
      }}
    >
      <Tabs
        value={activeTab}
        onChange={(val) => val && setActiveTab(val)}
        variant="outline"
        color="orange"
        styles={{
          tab: {
            padding: "6px 14px",
            fontSize: "11.5px",
            fontWeight: 800,
            letterSpacing: "0.04em",
            height: "34px",
          },
          list: {
            borderBottom: "none",
          },
        }}
      >
        <Tabs.List>
          <Tabs.Tab
            value="overview"
            leftSection={<FileText size={13} color="orange" />}
          >
            OVERVIEW
          </Tabs.Tab>
          <Tabs.Tab
            value="activities"
            leftSection={<Zap size={13} color="orange" />}
          >
            ACTIVITIES
          </Tabs.Tab>
        </Tabs.List>
      </Tabs>
    </Box>
  );
}
