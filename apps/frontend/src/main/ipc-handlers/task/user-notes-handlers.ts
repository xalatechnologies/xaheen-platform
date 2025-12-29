/**
 * User Notes IPC Handlers
 * 
 * Allows users to add context/notes to running tasks that agents can read.
 * Notes are stored in the task's spec directory as user_context.md
 */

import { ipcMain } from 'electron';
import path from 'path';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { IPC_CHANNELS, getSpecsDir } from '../../../shared/constants';
import { findTaskAndProject } from './shared';

interface UserNote {
  id: string;
  content: string;
  timestamp: string;
  category?: 'reference' | 'instruction' | 'context' | 'requirement';
}

interface UserNotesFile {
  taskId: string;
  specId: string;
  notes: UserNote[];
  lastUpdated: string;
}

/**
 * Get the path to the user notes file for a task
 */
function getUserNotesPath(specDir: string): string {
  return path.join(specDir, 'user_context.json');
}

/**
 * Get the path to the user context markdown file (for agent reading)
 */
function getUserContextMdPath(specDir: string): string {
  return path.join(specDir, 'user_context.md');
}

/**
 * Load user notes from the spec directory
 */
function loadUserNotes(specDir: string): UserNotesFile | null {
  const notesPath = getUserNotesPath(specDir);
  
  if (!existsSync(notesPath)) {
    return null;
  }
  
  try {
    const content = readFileSync(notesPath, 'utf-8');
    return JSON.parse(content) as UserNotesFile;
  } catch (err) {
    console.error('[UserNotes] Failed to load notes:', err);
    return null;
  }
}

/**
 * Save user notes to the spec directory
 */
function saveUserNotes(specDir: string, notes: UserNotesFile): boolean {
  const notesPath = getUserNotesPath(specDir);
  const mdPath = getUserContextMdPath(specDir);
  
  try {
    // Ensure spec directory exists
    if (!existsSync(specDir)) {
      mkdirSync(specDir, { recursive: true });
    }
    
    // Save JSON file
    writeFileSync(notesPath, JSON.stringify(notes, null, 2));
    
    // Also save as markdown for agent consumption
    const mdContent = generateMarkdownContent(notes);
    writeFileSync(mdPath, mdContent);
    
    return true;
  } catch (err) {
    console.error('[UserNotes] Failed to save notes:', err);
    return false;
  }
}

/**
 * Generate markdown content from user notes for agent consumption
 */
function generateMarkdownContent(notes: UserNotesFile): string {
  if (notes.notes.length === 0) {
    return '';
  }
  
  let md = `# User Context & Notes

> These notes were added by the human user during task execution.
> Please consider this context when planning and implementing.

---

`;

  // Group notes by category
  const grouped: Record<string, UserNote[]> = {
    instruction: [],
    requirement: [],
    reference: [],
    context: []
  };
  
  for (const note of notes.notes) {
    const category = note.category || 'context';
    if (!grouped[category]) {
      grouped[category] = [];
    }
    grouped[category].push(note);
  }
  
  // Generate sections
  const categoryLabels: Record<string, string> = {
    instruction: '## Instructions',
    requirement: '## Requirements',
    reference: '## References',
    context: '## Context Notes'
  };
  
  for (const [category, categoryNotes] of Object.entries(grouped)) {
    if (categoryNotes.length > 0) {
      md += `${categoryLabels[category]}\n\n`;
      for (const note of categoryNotes) {
        const time = new Date(note.timestamp).toLocaleString();
        md += `- **[${time}]** ${note.content}\n\n`;
      }
    }
  }
  
  md += `---
*Last updated: ${notes.lastUpdated}*
`;

  return md;
}

/**
 * Register user notes IPC handlers
 */
export function registerUserNotesHandlers(): void {
  /**
   * Add a user note to a task
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_ADD_USER_NOTE,
    async (_event, taskId: string, note: {
      content: string;
      category?: 'reference' | 'instruction' | 'context' | 'requirement';
    }) => {
      const { task, project } = findTaskAndProject(taskId);
      
      if (!task || !project) {
        return { success: false, error: 'Task or project not found' };
      }
      
      const specsDir = getSpecsDir(project.path);
      const specDir = path.join(specsDir, task.specId);
      
      // Load existing notes or create new
      let notesFile = loadUserNotes(specDir);
      
      if (!notesFile) {
        notesFile = {
          taskId,
          specId: task.specId,
          notes: [],
          lastUpdated: new Date().toISOString()
        };
      }
      
      // Add new note
      const newNote: UserNote = {
        id: `note_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        content: note.content,
        timestamp: new Date().toISOString(),
        category: note.category || 'context'
      };
      
      notesFile.notes.push(newNote);
      notesFile.lastUpdated = new Date().toISOString();
      
      // Save notes
      const saved = saveUserNotes(specDir, notesFile);
      
      if (saved) {
        return { success: true, note: newNote, totalNotes: notesFile.notes.length };
      } else {
        return { success: false, error: 'Failed to save note' };
      }
    }
  );

  /**
   * Get all user notes for a task
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_GET_USER_NOTES,
    async (_event, taskId: string) => {
      const { task, project } = findTaskAndProject(taskId);
      
      if (!task || !project) {
        return { success: false, notes: [], error: 'Task or project not found' };
      }
      
      const specsDir = getSpecsDir(project.path);
      const specDir = path.join(specsDir, task.specId);
      
      const notesFile = loadUserNotes(specDir);
      
      return {
        success: true,
        notes: notesFile?.notes || [],
        lastUpdated: notesFile?.lastUpdated || null
      };
    }
  );

  /**
   * Clear all user notes for a task
   */
  ipcMain.handle(
    IPC_CHANNELS.TASK_CLEAR_USER_NOTES,
    async (_event, taskId: string) => {
      const { task, project } = findTaskAndProject(taskId);
      
      if (!task || !project) {
        return { success: false, error: 'Task or project not found' };
      }
      
      const specsDir = getSpecsDir(project.path);
      const specDir = path.join(specsDir, task.specId);
      
      const emptyNotes: UserNotesFile = {
        taskId,
        specId: task.specId,
        notes: [],
        lastUpdated: new Date().toISOString()
      };
      
      const saved = saveUserNotes(specDir, emptyNotes);
      
      return { success: saved, error: saved ? undefined : 'Failed to clear notes' };
    }
  );
}
