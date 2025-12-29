# Event Bus Quick Start Guide

## 🚀 Get Started in 5 Minutes

### Step 1: Initialize Event Bus (1 minute)

Add to `apps/frontend/src/main/index.ts`:

```typescript
import { initializeEventBus } from './event-bus/integration-example';

app.on('ready', async () => {
  // Initialize event bus BEFORE creating window
  initializeEventBus();

  // Your existing code...
  createWindow();
});
```

**That's it!** The event bus is now running and listening for events.

### Step 2: Test It (1 minute)

Open DevTools console and try:

```typescript
// In main process (or via IPC)
const { getEventBus } = require('./event-bus');
const bus = getEventBus();

// Subscribe
bus.on('test:*', (event) => {
  console.log('Received event:', event);
});

// Emit
await bus.emit({
  type: 'test:hello',
  source: 'console',
  projectId: 'test',
  payload: { message: 'Hello EventBus!' }
});

// Output: Received event: { type: 'test:hello', ... }
```

### Step 3: Integrate with KB (Optional - 2 minutes)

Choose ONE KB handler to enhance:

```typescript
// apps/frontend/src/main/ipc-handlers/kb-handlers.ts
import { getKBIntegration } from '../event-bus';

const kbInt = getKBIntegration();

// OLD:
ipcMain.handle('kb:save-document', async (_, { projectPath, category, name, content }) => {
  await saveKBDocument(projectPath, category, name, content);
  return { success: true };
});

// NEW (with events):
ipcMain.handle('kb:save-document', async (_, { projectPath, category, name, content }) => {
  await kbInt.createDocument(
    {
      id: `${category}-${name}-${Date.now()}`,
      category,
      name,
      content,
      size: new Blob([content]).size,
      projectId: projectPath
    },
    (doc) => saveKBDocument(projectPath, doc.category, doc.name, doc.content)
  );
  return { success: true };
});
```

### Step 4: Add Monitoring Dashboard (Optional - 1 minute)

Add to your settings or debug page:

```tsx
// apps/frontend/src/renderer/pages/Settings.tsx
import { EventMonitorDashboard } from '../components/event-bus/EventMonitorDashboard';

export function SettingsPage() {
  return (
    <Tabs>
      <TabsContent value="general">...</TabsContent>
      <TabsContent value="events">
        <EventMonitorDashboard />
      </TabsContent>
    </Tabs>
  );
}
```

## 🎯 What You Get Immediately

✅ Event bus running in main process
✅ All events logged and tracked
✅ Metrics collection started
✅ Ready for service integrations
✅ Non-breaking (existing code unchanged)

## 🔄 Example Workflow (Auto-Working)

Once integrated, creating a KB document triggers:

```
User saves document
    ↓
kb:document:created event emitted
    ↓
Subscribers react automatically:
  ├─→ AI summarizer processes it
  ├─→ Graphiti extracts concepts
  ├─→ Supabase backs it up
  ├─→ Context updates if needed
  └─→ Dashboard shows event
```

## 📊 See It Working

Check the monitoring dashboard to see:
- Real-time event stream
- Queue depths (local & cloud)
- System health
- Event metrics

## 🎓 Next Steps

1. **Enhance more handlers**: Gradually migrate KB, BMAD, Context handlers
2. **Add subscribers**: Create listeners for cross-feature integration
3. **Setup Supabase**: Enable cloud job processing (optional)
4. **Add service adapters**: Integrate Linear, GitHub, Notion, Slack

## 🆘 Troubleshooting

**No events appearing?**
- Check that `initializeEventBus()` is called in main/index.ts
- Open DevTools → Console → Look for `[EventBus]` logs

**Events not reaching dashboard?**
- Make sure IPC channel `eventbus:event-logged` is forwarding to renderer
- Check that EventMonitorDashboard component is rendered

**Need help?**
- Full docs: `apps/frontend/src/main/event-bus/README.md`
- Examples: `apps/frontend/src/main/event-bus/examples/`
- Types: `apps/frontend/src/main/event-bus/types.ts`

## 💡 Pro Tips

1. **Start small**: Integrate one feature first, verify it works, then expand
2. **Use wildcards**: `bus.on('kb:*', ...)` catches all KB events
3. **Check metrics**: `bus.getAllMetrics()` shows performance data
4. **Test events**: Create test events to verify subscribers work
5. **Monitor errors**: `bus.onInternal(...)` catches handler failures

---

**You're ready to connect your entire system!** 🚀
