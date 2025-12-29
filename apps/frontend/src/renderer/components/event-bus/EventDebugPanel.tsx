/**
 * Event Debug Panel
 *
 * Provides time-travel debugging and event replay capabilities
 */

import React, { useState, useEffect } from 'react';
import { Card } from '../ui/card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ScrollArea } from '../ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { Badge } from '../ui/badge';
import {
  Play,
  Pause,
  FastForward,
  Download,
  Upload,
  Camera,
  RotateCcw,
  Search,
  Filter,
  Trash2,
  BarChart3
} from 'lucide-react';

interface Event {
  id: string;
  type: string;
  source: string;
  projectId: string;
  timestamp: number;
  payload: any;
}

interface EventStats {
  totalEvents: number;
  eventsByType: Record<string, number>;
  eventsBySource: Record<string, number>;
  timeRange: { start: number; end: number } | null;
}

export function EventDebugPanel(): JSX.Element {
  const [events, setEvents] = useState<Event[]>([]);
  const [filteredEvents, setFilteredEvents] = useState<Event[]>([]);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [isReplaying, setIsReplaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<number>(1.0);

  // Load statistics on mount
  useEffect(() => {
    loadStatistics();
    const interval = setInterval(loadStatistics, 5000); // Refresh every 5s
    return () => clearInterval(interval);
  }, []);

  // Filter events when search/filter changes
  useEffect(() => {
    filterEvents();
  }, [searchQuery, selectedType, selectedSource, events]);

  const loadStatistics = async (): Promise<void> => {
    try {
      const result = await window.electronAPI.eventBus.replayStats();
      if (result.success) {
        setStats(result.stats);
      }
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  };

  const filterEvents = async (): Promise<void> => {
    try {
      const filter: any = {};

      if (selectedType !== 'all') {
        filter.types = [selectedType];
      }

      if (selectedSource !== 'all') {
        filter.sources = [selectedSource];
      }

      if (searchQuery) {
        filter.searchQuery = searchQuery;
      }

      const result = await window.electronAPI.eventBus.replayFilter(filter);
      if (result.success) {
        setFilteredEvents(result.events);
        setEvents(result.events);
      }
    } catch (error) {
      console.error('Failed to filter events:', error);
    }
  };

  const handleSearch = async (): Promise<void> => {
    if (!searchQuery) {
      await filterEvents();
      return;
    }

    try {
      const result = await window.electronAPI.eventBus.replaySearch(searchQuery);
      if (result.success) {
        setFilteredEvents(result.events);
      }
    } catch (error) {
      console.error('Search failed:', error);
    }
  };

  const handleReplay = async (): Promise<void> => {
    setIsReplaying(true);
    try {
      const options: any = {
        speed: replaySpeed,
        skipDelay: replaySpeed === 0
      };

      if (selectedType !== 'all' || selectedSource !== 'all' || searchQuery) {
        options.filter = {};
        if (selectedType !== 'all') options.filter.types = [selectedType];
        if (selectedSource !== 'all') options.filter.sources = [selectedSource];
        if (searchQuery) options.filter.searchQuery = searchQuery;
      }

      await window.electronAPI.eventBus.replayReplay(options);
    } catch (error) {
      console.error('Replay failed:', error);
    } finally {
      setIsReplaying(false);
    }
  };

  const handleCreateSnapshot = async (): Promise<void> => {
    try {
      const result = await window.electronAPI.eventBus.replaySnapshot();
      if (result.success) {
        // Save snapshot to local storage for quick restore
        localStorage.setItem('eventbus-snapshot', JSON.stringify(result.snapshot));
        alert('Snapshot created successfully');
      }
    } catch (error) {
      console.error('Snapshot creation failed:', error);
    }
  };

  const handleRestoreSnapshot = async (): Promise<void> => {
    try {
      const snapshotJson = localStorage.getItem('eventbus-snapshot');
      if (!snapshotJson) {
        alert('No snapshot found');
        return;
      }

      const snapshot = JSON.parse(snapshotJson);
      const result = await window.electronAPI.eventBus.replayRestore(snapshot);
      if (result.success) {
        await loadStatistics();
        await filterEvents();
        alert('Snapshot restored successfully');
      }
    } catch (error) {
      console.error('Snapshot restore failed:', error);
    }
  };

  const handleExport = async (): Promise<void> => {
    try {
      const filter: any = {};
      if (selectedType !== 'all') filter.types = [selectedType];
      if (selectedSource !== 'all') filter.sources = [selectedSource];

      const result = await window.electronAPI.eventBus.replayExport(filter);
      if (result.success) {
        // Trigger download
        const blob = new Blob([result.json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `events-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Export failed:', error);
    }
  };

  const handleClear = async (): Promise<void> => {
    if (!confirm('Are you sure you want to clear all event history? This cannot be undone.')) {
      return;
    }

    try {
      await window.electronAPI.eventBus.replayClear();
      setEvents([]);
      setFilteredEvents([]);
      await loadStatistics();
    } catch (error) {
      console.error('Clear failed:', error);
    }
  };

  const formatTimestamp = (ts: number): string => {
    const date = new Date(ts);
    return date.toLocaleTimeString();
  };

  const getEventTypeColor = (type: string): string => {
    if (type.startsWith('bmad:')) return 'bg-blue-500';
    if (type.startsWith('agent:')) return 'bg-green-500';
    if (type.startsWith('kb:')) return 'bg-purple-500';
    return 'bg-gray-500';
  };

  return (
    <div className="flex flex-col h-full gap-4 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Event Debugging</h2>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleCreateSnapshot}>
            <Camera className="w-4 h-4 mr-2" />
            Snapshot
          </Button>
          <Button size="sm" variant="outline" onClick={handleRestoreSnapshot}>
            <RotateCcw className="w-4 h-4 mr-2" />
            Restore
          </Button>
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
          <Button size="sm" variant="destructive" onClick={handleClear}>
            <Trash2 className="w-4 h-4 mr-2" />
            Clear
          </Button>
        </div>
      </div>

      <Tabs defaultValue="events" className="flex-1">
        <TabsList>
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="statistics">Statistics</TabsTrigger>
          <TabsTrigger value="replay">Replay</TabsTrigger>
        </TabsList>

        {/* Events Tab */}
        <TabsContent value="events" className="flex flex-col gap-4 h-full">
          {/* Search & Filter */}
          <div className="flex gap-2">
            <div className="flex-1 flex gap-2">
              <Input
                placeholder="Search events..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
              <Button size="sm" onClick={handleSearch}>
                <Search className="w-4 h-4" />
              </Button>
            </div>

            <select
              className="px-3 py-2 border rounded-md"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
            >
              <option value="all">All Types</option>
              {stats?.eventsByType && Object.keys(stats.eventsByType).map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>

            <select
              className="px-3 py-2 border rounded-md"
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
            >
              <option value="all">All Sources</option>
              {stats?.eventsBySource && Object.keys(stats.eventsBySource).map(source => (
                <option key={source} value={source}>{source}</option>
              ))}
            </select>
          </div>

          {/* Event List */}
          <ScrollArea className="flex-1 border rounded-md">
            <div className="p-4 space-y-2">
              {filteredEvents.map((event) => (
                <Card key={event.id} className="p-3">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Badge className={getEventTypeColor(event.type)}>
                          {event.type}
                        </Badge>
                        <span className="text-xs text-gray-500">{event.source}</span>
                        <span className="text-xs text-gray-400">{formatTimestamp(event.timestamp)}</span>
                      </div>
                      <pre className="mt-2 text-xs overflow-x-auto">
                        {JSON.stringify(event.payload, null, 2)}
                      </pre>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Statistics Tab */}
        <TabsContent value="statistics" className="flex flex-col gap-4">
          {stats && (
            <>
              <Card className="p-4">
                <h3 className="text-lg font-semibold mb-2">Overview</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-sm text-gray-500">Total Events</div>
                    <div className="text-2xl font-bold">{stats.totalEvents.toLocaleString()}</div>
                  </div>
                  {stats.timeRange && (
                    <div>
                      <div className="text-sm text-gray-500">Time Range</div>
                      <div className="text-sm">
                        {new Date(stats.timeRange.start).toLocaleString()} -
                        {new Date(stats.timeRange.end).toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="text-lg font-semibold mb-2">Events by Type</h3>
                <div className="space-y-2">
                  {Object.entries(stats.eventsByType)
                    .sort(([, a], [, b]) => b - a)
                    .map(([type, count]) => (
                      <div key={type} className="flex items-center justify-between">
                        <span className="text-sm">{type}</span>
                        <Badge variant="secondary">{count}</Badge>
                      </div>
                    ))}
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="text-lg font-semibold mb-2">Events by Source</h3>
                <div className="space-y-2">
                  {Object.entries(stats.eventsBySource)
                    .sort(([, a], [, b]) => b - a)
                    .map(([source, count]) => (
                      <div key={source} className="flex items-center justify-between">
                        <span className="text-sm">{source}</span>
                        <Badge variant="secondary">{count}</Badge>
                      </div>
                    ))}
                </div>
              </Card>
            </>
          )}
        </TabsContent>

        {/* Replay Tab */}
        <TabsContent value="replay" className="flex flex-col gap-4">
          <Card className="p-4">
            <h3 className="text-lg font-semibold mb-4">Replay Controls</h3>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium mb-2 block">Replay Speed</label>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={replaySpeed === 0 ? 'default' : 'outline'}
                    onClick={() => setReplaySpeed(0)}
                  >
                    Instant
                  </Button>
                  <Button
                    size="sm"
                    variant={replaySpeed === 2.0 ? 'default' : 'outline'}
                    onClick={() => setReplaySpeed(2.0)}
                  >
                    2x
                  </Button>
                  <Button
                    size="sm"
                    variant={replaySpeed === 1.0 ? 'default' : 'outline'}
                    onClick={() => setReplaySpeed(1.0)}
                  >
                    1x (Real-time)
                  </Button>
                  <Button
                    size="sm"
                    variant={replaySpeed === 0.5 ? 'default' : 'outline'}
                    onClick={() => setReplaySpeed(0.5)}
                  >
                    0.5x
                  </Button>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Events to Replay</label>
                <div className="text-sm text-gray-500">
                  {filteredEvents.length} events selected
                  {selectedType !== 'all' && ` (type: ${selectedType})`}
                  {selectedSource !== 'all' && ` (source: ${selectedSource})`}
                  {searchQuery && ` (search: "${searchQuery}")`}
                </div>
              </div>

              <Button
                className="w-full"
                onClick={handleReplay}
                disabled={isReplaying || filteredEvents.length === 0}
              >
                {isReplaying ? (
                  <>
                    <Pause className="w-4 h-4 mr-2" />
                    Replaying...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 mr-2" />
                    Replay Events
                  </>
                )}
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="text-lg font-semibold mb-2">⚠️ Replay Warning</h3>
            <p className="text-sm text-gray-600">
              Replaying events will re-emit them to the event bus, which may trigger side effects
              (creating issues, sending notifications, etc.). Use with caution in production environments.
            </p>
            <p className="text-sm text-gray-600 mt-2">
              Consider creating a snapshot before replaying to restore state if needed.
            </p>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
