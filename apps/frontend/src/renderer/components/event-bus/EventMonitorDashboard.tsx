/**
 * Event Bus Monitoring Dashboard
 * Real-time visualization of event flow and job queue status
 */

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { ScrollArea } from '../ui/scroll-area';
import { Activity, Zap, Cloud, HardDrive, AlertCircle, CheckCircle, Clock } from 'lucide-react';

interface EventLog {
  id: string;
  type: string;
  source: string;
  timestamp: Date;
  status: 'success' | 'error';
}

interface QueueMetrics {
  local: { pending: number; processing: number };
  cloud: { pending: number; processing: number };
}

export function EventMonitorDashboard(): React.ReactElement {
  const [recentEvents, setRecentEvents] = useState<EventLog[]>([]);
  const [queueMetrics, setQueueMetrics] = useState<QueueMetrics>({
    local: { pending: 0, processing: 0 },
    cloud: { pending: 0, processing: 0 }
  });
  const [systemHealth, setSystemHealth] = useState({
    eventBus: true,
    jobQueue: true,
    cloudConnection: true
  });

  useEffect(() => {
    // Listen for event bus updates from main process
    const handleEventUpdate = (_event: unknown, data: EventLog) => {
      setRecentEvents(prev => [data, ...prev].slice(0, 50));
    };

    const handleMetricsUpdate = (_event: unknown, metrics: QueueMetrics) => {
      setQueueMetrics(metrics);
    };

    window.electron.ipcRenderer.on('eventbus:event-logged', handleEventUpdate);
    window.electron.ipcRenderer.on('eventbus:metrics-updated', handleMetricsUpdate);

    // Request initial data
    window.electron.ipcRenderer.send('eventbus:get-metrics');

    // Refresh metrics every 5 seconds
    const interval = setInterval(() => {
      window.electron.ipcRenderer.send('eventbus:get-metrics');
    }, 5000);

    return () => {
      window.electron.ipcRenderer.removeAllListeners('eventbus:event-logged');
      window.electron.ipcRenderer.removeAllListeners('eventbus:metrics-updated');
      clearInterval(interval);
    };
  }, []);

  const getEventIcon = (type: string) => {
    if (type.startsWith('kb:')) return <HardDrive className="h-4 w-4" />;
    if (type.startsWith('cloud:')) return <Cloud className="h-4 w-4" />;
    if (type.startsWith('agent:')) return <Zap className="h-4 w-4" />;
    return <Activity className="h-4 w-4" />;
  };

  const getEventColor = (type: string) => {
    if (type.includes('created')) return 'text-green-500';
    if (type.includes('updated')) return 'text-blue-500';
    if (type.includes('deleted')) return 'text-red-500';
    if (type.includes('error')) return 'text-orange-500';
    return 'text-foreground';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4">
      {/* System Health Cards */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Event Bus
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-bold">{recentEvents.length}</span>
            <Badge variant={systemHealth.eventBus ? 'default' : 'destructive'}>
              {systemHealth.eventBus ? (
                <><CheckCircle className="h-3 w-3 mr-1" />Healthy</>
              ) : (
                <><AlertCircle className="h-3 w-3 mr-1" />Down</>
              )}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Events processed
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <HardDrive className="h-4 w-4" />
            Local Queue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Pending</span>
              <Badge variant="secondary">{queueMetrics.local.pending}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Processing</span>
              <Badge variant="outline">{queueMetrics.local.processing}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cloud className="h-4 w-4" />
            Cloud Queue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Pending</span>
              <Badge variant="secondary">{queueMetrics.cloud.pending}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Processing</span>
              <Badge variant="outline">{queueMetrics.cloud.processing}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Event Stream */}
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Activity className="h-4 w-4" />
            Recent Events
            <Badge variant="secondary" className="ml-auto">{recentEvents.length}/50</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[400px]">
            <div className="space-y-2">
              {recentEvents.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  No events yet. Events will appear here as they're processed.
                </div>
              ) : (
                recentEvents.map((event) => (
                  <div
                    key={event.id}
                    className="flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                  >
                    <div className={`mt-0.5 ${getEventColor(event.type)}`}>
                      {getEventIcon(event.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-medium truncate">
                          {event.type}
                        </span>
                        <Badge variant="outline" className="text-[10px] h-4 px-1">
                          {event.source}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {new Date(event.timestamp).toLocaleTimeString()}
                      </p>
                    </div>
                    <div>
                      {event.status === 'success' ? (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-orange-500" />
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

export default EventMonitorDashboard;
