import { useState, useEffect, useRef } from 'react'
import { Box, Text, Group, Button, Center, Stack, useComputedColorScheme } from '@mantine/core'
import { AppCard } from './common/AppCard'
import { ArrowDown, Terminal, Activity } from 'lucide-react'
import { loggerService, LogEntry, LogCategory } from '../services/LoggerService'

export function LogsView() {
  const computedColorScheme = useComputedColorScheme('dark')
  const isDark = computedColorScheme === 'dark'
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [isAtBottom, setIsAtBottom] = useState(true)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return loggerService.subscribe((updated) => setLogs([...updated].reverse()))
  }, [])

  const handleScroll = () => {
    if (!containerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    setIsAtBottom(scrollHeight - scrollTop - clientHeight < 25)
  }

  const scrollToBottom = () => {
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: containerRef.current.scrollHeight, behavior: 'smooth' })
      setIsAtBottom(true)
    }
  }

  useEffect(() => {
    if (isAtBottom && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [logs, isAtBottom])

  // Cmd+A / Ctrl+A handler: Selects ONLY the log container text
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      e.stopPropagation()
      const sel = window.getSelection()
      const range = document.createRange()
      if (containerRef.current && sel) {
        range.selectNodeContents(containerRef.current)
        sel.removeAllRanges()
        sel.addRange(range)
      }
    }
  }

  const getCategoryColor = (cat: LogCategory) => {
    switch (cat) {
      case 'HTTP':
        return isDark ? 'blue.4' : 'blue.7'
      case 'UI':
        return isDark ? 'violet.4' : 'violet.7'
      case 'DB':
        return isDark ? 'orange.4' : 'orange.7'
      case 'INFO':
        return isDark ? 'green.4' : 'green.7'
      case 'WARN':
        return isDark ? 'yellow.5' : 'yellow.9'
      case 'ERROR':
        return isDark ? 'red.4' : 'red.7'
      default:
        return 'dimmed'
    }
  }

  return (
    <AppCard
      p={0}
      h="100%"
      bg={isDark ? 'dark.8' : 'gray.0'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* Header bar matching rest of UI cards */}
      <Group
        justify="space-between"
        align="center"
        gap="xs"
        px="md"
        pt="md"
        pb="xs"
        style={{ borderBottom: '1px solid var(--mantine-color-border)' }}
      >
        <Group gap="xs">
          <Activity size={14} color="orange" />
          <Text size="xs" fw={800}>
            SYSTEM LOGS
          </Text>
        </Group>
      </Group>

      <Box
        ref={containerRef}
        tabIndex={0}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        p="md"
        pt="xs"
        ff="monospace"
        fz="xs"
        c={isDark ? 'gray.3' : 'dark.8'}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden', // Prevent horizontal scrolling
          outline: 'none',
          userSelect: 'text'
        }}
      >
        {logs.length === 0 ? (
          <Center h="100%">
            <Stack align="center" gap="xs">
              <Terminal size={32} color="gray" style={{ opacity: 0.3 }} />
              <Text size="xs" c="dimmed" fw={700}>
                Live log stream active. Waiting for system events...
              </Text>
            </Stack>
          </Center>
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              style={{
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                padding: '2px 0',
                lineHeight: 1.45
              }}
            >
              <Text component="span" c="dimmed" fz="10.5px">
                [{log.timestamp}]
              </Text>{' '}
              <Text component="span" c={getCategoryColor(log.category)} fw={700} fz="10.5px">
                [{log.category}]
              </Text>{' '}
              <Text component="span" c={isDark ? 'gray.2' : 'dark.9'} fz="xs">
                {log.message}
                {log.details ? ` (${log.details})` : ''}
              </Text>
            </div>
          ))
        )}
      </Box>

      {/* Floating Auto-Scroll Resume Button */}
      {!isAtBottom && (
        <Button
          size="xs"
          variant="filled"
          color="orange"
          radius="xl"
          onClick={scrollToBottom}
          leftSection={<ArrowDown size={12} />}
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10,
            fontSize: '10.5px',
            fontWeight: 700
          }}
        >
          Resume Auto-Scroll
        </Button>
      )}
    </AppCard>
  )
}
