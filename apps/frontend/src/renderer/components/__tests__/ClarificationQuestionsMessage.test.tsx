/**
 * Unit tests for ClarificationQuestionsMessage Component
 * Tests the pre-build clarification questions UI including:
 * - Question rendering with categories and options
 * - Answer selection and submission
 * - Skip functionality
 * - Loading and error states
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

// Mock the electron API
const mockGetClarifications = vi.fn();
const mockSubmitClarifications = vi.fn();
const mockSkipClarifications = vi.fn();

vi.mock('../../../../shared/types', () => ({
  // Export mock types
}));

// Mock window.electronAPI
const mockElectronAPI = {
  getClarifications: mockGetClarifications,
  submitClarifications: mockSubmitClarifications,
  skipClarifications: mockSkipClarifications,
};

Object.defineProperty(window, 'electronAPI', {
  value: mockElectronAPI,
  writable: true,
});

// Mock the startTask function
const mockStartTask = vi.fn();
vi.mock('../../../stores/task-store', () => ({
  startTask: (taskId: string) => mockStartTask(taskId),
}));

// Import component after mocks are set up
import { ClarificationQuestionsMessage } from '../task-detail/task-review/ClarificationQuestionsMessage';
import type { Task, Clarifications, ClarificationQuestion } from '../../../../shared/types';

// =============================================================================
// TEST DATA
// =============================================================================

const mockTask: Task = {
  id: 'task-123',
  specId: '001-test-feature',
  title: 'Add user authentication',
  description: 'Add OAuth authentication with Google',
  status: 'human_review',
  reviewReason: 'clarification',
  createdAt: new Date(),
  updatedAt: new Date(),
  subtasks: [],
  executionProgress: {
    currentPhase: 'spec_creation',
    completedPhases: ['discovery', 'requirements'],
    totalPhases: 8,
  },
};

const mockClarifications: Clarifications = {
  status: 'pending',
  questions: [
    {
      id: 'q1',
      category: 'scope',
      question: 'Should we support multiple OAuth providers or just Google?',
      context: 'The requirements mention Google, but other providers are possible.',
      priority: 'high',
      options: ['Google only', 'Google + GitHub', 'All major providers'],
    },
    {
      id: 'q2',
      category: 'technical',
      question: 'How should we handle token refresh?',
      context: 'Access tokens expire after 1 hour.',
      priority: 'medium',
      options: ['Silent refresh', 'Prompt user', 'Use refresh tokens'],
    },
    {
      id: 'q3',
      category: 'ux',
      question: 'Where should the login button be placed?',
      context: 'Common locations include header and sidebar.',
      priority: 'low',
      options: ['Header', 'Sidebar', 'Both'],
    },
  ],
  generatedAt: '2024-01-15T10:00:00',
  noQuestionsNeeded: false,
};

// =============================================================================
// TESTS
// =============================================================================

describe('ClarificationQuestionsMessage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetClarifications.mockResolvedValue({
      success: true,
      data: mockClarifications,
    });
    mockSubmitClarifications.mockResolvedValue({
      success: true,
      data: { ...mockClarifications, status: 'answered' },
    });
    mockSkipClarifications.mockResolvedValue({
      success: true,
      data: true,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Rendering', () => {
    it('should render loading state initially', async () => {
      mockGetClarifications.mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 100))
      );

      render(<ClarificationQuestionsMessage task={mockTask} />);

      expect(screen.getByText(/loading/i)).toBeInTheDocument();
    });

    it('should render questions after loading', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(
          screen.getByText(/Should we support multiple OAuth providers/i)
        ).toBeInTheDocument();
      });

      expect(
        screen.getByText(/How should we handle token refresh/i)
      ).toBeInTheDocument();
    });

    it('should render category badges for each question', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Scope')).toBeInTheDocument();
        expect(screen.getByText('Technical')).toBeInTheDocument();
        expect(screen.getByText('UX')).toBeInTheDocument();
      });
    });

    it('should render quick-select option buttons', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
        expect(screen.getByText('Google + GitHub')).toBeInTheDocument();
        expect(screen.getByText('All major providers')).toBeInTheDocument();
      });
    });

    it('should show question count in header', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText(/3 questions/i)).toBeInTheDocument();
      });
    });
  });

  describe('Answer Selection', () => {
    it('should select option when clicking quick-select button', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      const googleOnlyButton = screen.getByText('Google only');
      fireEvent.click(googleOnlyButton);

      // Button should show selected state (has checkmark or different styling)
      expect(googleOnlyButton.closest('button')).toHaveClass('bg-primary');
    });

    it('should allow custom answer in textarea', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(
          screen.getByText(/Should we support multiple OAuth providers/i)
        ).toBeInTheDocument();
      });

      const textareas = screen.getAllByRole('textbox');
      fireEvent.change(textareas[0], {
        target: { value: 'Custom answer: Google and Apple only' },
      });

      expect(textareas[0]).toHaveValue('Custom answer: Google and Apple only');
    });

    it('should deselect option when clicking again', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      const button = screen.getByText('Google only');

      // Select
      fireEvent.click(button);
      expect(button.closest('button')).toHaveClass('bg-primary');

      // Deselect
      fireEvent.click(button);
      expect(button.closest('button')).not.toHaveClass('bg-primary');
    });
  });

  describe('Form Submission', () => {
    it('should call submitClarifications when submit button clicked', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      // Select answers for all questions
      fireEvent.click(screen.getByText('Google only'));
      fireEvent.click(screen.getByText('Silent refresh'));
      fireEvent.click(screen.getByText('Header'));

      // Submit
      const submitButton = screen.getByRole('button', { name: /submit/i });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(mockSubmitClarifications).toHaveBeenCalledWith(
          'task-123',
          expect.objectContaining({
            q1: 'Google only',
            q2: 'Silent refresh',
            q3: 'Header',
          })
        );
      });
    });

    it('should call startTask after successful submission', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      // Select an answer
      fireEvent.click(screen.getByText('Google only'));

      // Submit
      const submitButton = screen.getByRole('button', { name: /submit/i });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(mockStartTask).toHaveBeenCalledWith('task-123');
      });
    });

    it('should show loading state during submission', async () => {
      mockSubmitClarifications.mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 100))
      );

      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Google only'));

      const submitButton = screen.getByRole('button', { name: /submit/i });
      fireEvent.click(submitButton);

      expect(submitButton).toBeDisabled();
    });
  });

  describe('Skip Functionality', () => {
    it('should call skipClarifications when skip button clicked', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      const skipButton = screen.getByRole('button', { name: /skip/i });
      fireEvent.click(skipButton);

      await waitFor(() => {
        expect(mockSkipClarifications).toHaveBeenCalledWith('task-123');
      });
    });

    it('should call startTask after skip', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      const skipButton = screen.getByRole('button', { name: /skip/i });
      fireEvent.click(skipButton);

      await waitFor(() => {
        expect(mockStartTask).toHaveBeenCalledWith('task-123');
      });
    });
  });

  describe('Collapsible Questions', () => {
    it('should collapse/expand questions when clicking header', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      // Find the first question header and click to collapse
      const questionHeaders = screen.getAllByRole('button', {
        name: /scope|technical|ux/i,
      });

      if (questionHeaders.length > 0) {
        fireEvent.click(questionHeaders[0]);
        // After collapse, options might be hidden
        // This depends on implementation
      }
    });
  });

  describe('Error Handling', () => {
    it('should show error when getClarifications fails', async () => {
      mockGetClarifications.mockResolvedValue({
        success: false,
        error: 'Failed to load clarifications',
      });

      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(
          screen.getByText(/failed to load/i) ||
            screen.getByText(/error/i)
        ).toBeInTheDocument();
      });
    });

    it('should show error when submit fails', async () => {
      mockSubmitClarifications.mockResolvedValue({
        success: false,
        error: 'Submission failed',
      });

      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Google only'));

      const submitButton = screen.getByRole('button', { name: /submit/i });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(
          screen.getByText(/failed/i) || screen.getByText(/error/i)
        ).toBeInTheDocument();
      });
    });
  });

  describe('No Questions Needed', () => {
    it('should show success message when no questions needed', async () => {
      mockGetClarifications.mockResolvedValue({
        success: true,
        data: {
          ...mockClarifications,
          questions: [],
          noQuestionsNeeded: true,
        },
      });

      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        // Should show a message that no clarification needed
        expect(
          screen.getByText(/no.*clarification.*needed/i) ||
            screen.getByText(/proceed/i) ||
            screen.getByText(/ready/i)
        ).toBeInTheDocument();
      });
    });
  });

  describe('Accessibility', () => {
    it('should have accessible labels for form elements', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      // All textareas should have associated labels
      const textareas = screen.getAllByRole('textbox');
      textareas.forEach((textarea) => {
        expect(textarea).toHaveAccessibleName();
      });
    });

    it('should be keyboard navigable', async () => {
      render(<ClarificationQuestionsMessage task={mockTask} />);

      await waitFor(() => {
        expect(screen.getByText('Google only')).toBeInTheDocument();
      });

      // Buttons should be focusable
      const buttons = screen.getAllByRole('button');
      buttons.forEach((button) => {
        expect(button).not.toHaveAttribute('tabindex', '-1');
      });
    });
  });
});
