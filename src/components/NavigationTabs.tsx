import { useEffect } from "react";
import {
  Box,
  Tabs,
  Group,
  Button,
  ActionIcon,
  Tooltip,
  useMantineColorScheme,
  useComputedColorScheme,
} from "@mantine/core";
import { FileText, Zap, Activity, Sun, Moon, Settings } from "lucide-react";
import { useAppStore } from "../store/useAppStore";

export function NavigationTabs() {
  const { activeTab, setActiveTab, setShowSettings } = useAppStore();
  const primaryColor = useAppStore((state: any) => state.primaryColor);
  const showLogsTab = useAppStore((state: any) => state.showLogsTab);
  const { setColorScheme } = useMantineColorScheme();
  const computedColorScheme = useComputedColorScheme("dark");
  const isDark = computedColorScheme === "dark";

  // Auto switch theme if system OS theme changes while app is running
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      setColorScheme(e.matches ? "dark" : "light");
    };
    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => mediaQuery.removeEventListener("change", handleSystemThemeChange);
  }, [setColorScheme]);

  const toggleTheme = () => {
    setColorScheme(isDark ? "light" : "dark");
  };

  return (
    <Box px="md" h="100%" display="flex" style={{ alignItems: "center" }}>
      <Group justify="space-between" align="center" style={{ width: "100%" }}>
        <Tabs
          value={activeTab}
          onChange={(val) => val && setActiveTab(val)}
          variant="outline"
          color={primaryColor}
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
          <Tabs.List>
            <Tabs.Tab
              value="overview"
              leftSection={<FileText size={13} color={`var(--mantine-color-${primaryColor}-filled)`} />}
            >
              OVERVIEW
            </Tabs.Tab>
            <Tabs.Tab
              value="activities"
              leftSection={<Zap size={13} color={`var(--mantine-color-${primaryColor}-filled)`} />}
            >
              ACTIVITIES
            </Tabs.Tab>
            {showLogsTab && (
              <Tabs.Tab
                value="logs"
                leftSection={<Activity size={13} color={`var(--mantine-color-${primaryColor}-filled)`} />}
              >
                LOGS
              </Tabs.Tab>
            )}
          </Tabs.List>
        </Tabs>

        <Group gap="xs">
          {/* Single Small Theme Toggle Button with Icon and Text */}
          <Tooltip
            label={`Switch to ${isDark ? "Light" : "Dark"} Mode`}
            openDelay={0}
            closeDelay={0}
            withinPortal
            zIndex={3000}
          >
            <Button
              onClick={toggleTheme}
              variant="subtle"
              color="gray"
              size="xs"
              h={24}
              px={8}
              fz={11}
              fw={700}
              leftSection={isDark ? <Moon size={12} /> : <Sun size={12} />}
            >
              {isDark ? "Dark" : "Light"}
            </Button>
          </Tooltip>

          <Tooltip label="Portal Settings" openDelay={0} closeDelay={0} withinPortal zIndex={3000}>
            <ActionIcon onClick={() => setShowSettings(true)} variant="subtle" color="gray" size="sm">
              <Settings size={15} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
    </Box>
  );
}
