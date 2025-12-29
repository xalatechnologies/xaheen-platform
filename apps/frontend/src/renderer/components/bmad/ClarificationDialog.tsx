/**
 * BMAD Clarification Dialog
 * 
 * Interactive dialog for gathering clarifications before artifact generation.
 * Allows users to have a conversation with AI agents to refine requirements.
 */

import { useState, type ReactNode } from 'react';
import {
  MessageSquare,
  Send,
  Loader2,
  CheckCircle2,
  HelpCircle,
  User,
  Bot,
  X
} from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { ScrollArea } from '../ui/scroll-area';
import { Textarea } from '../ui/textarea';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';

interface ClarificationQA {
  question: string;
  answer: string;
  category: 'requirements' | 'technical' | 'scope' | 'timeline' | 'users';
}

interface Message {
  id: string;
  role: 'user' | 'agent';
  content: string;
  timestamp: Date;
}

interface ClarificationDialogProps {
  artifactType: string;
  agentRole: string;
  questions: string[];
  onComplete: (clarifications: ClarificationQA[]) => void;
  onCancel: () => void;
  onSendMessage?: (message: string) => Promise<string>;
  isLoading?: boolean;
}

const CATEGORY_MAP: Record<string, ClarificationQA['category']> = {
  'users': 'users',
  'user': 'users',
  'target': 'users',
  'persona': 'users',
  'success': 'requirements',
  'metric': 'requirements',
  'kpi': 'requirements',
  'feature': 'requirements',
  'scope': 'scope',
  'boundary': 'scope',
  'priority': 'requirements',
  'timeline': 'timeline',
  'deadline': 'timeline',
  'phase': 'timeline',
  'technical': 'technical',
  'architecture': 'technical',
  'performance': 'technical',
  'security': 'technical',
  'integration': 'technical',
  'scale': 'technical',
  'compliance': 'technical'
};

function categorizeQuestion(question: string): ClarificationQA['category'] {
  const lowerQuestion = question.toLowerCase();
  for (const [keyword, category] of Object.entries(CATEGORY_MAP)) {
    if (lowerQuestion.includes(keyword)) {
      return category;
    }
  }
  return 'requirements';
}

export function ClarificationDialog({
  artifactType,
  agentRole,
  questions,
  onComplete,
  onCancel,
  onSendMessage,
  isLoading = false
}: ClarificationDialogProps): ReactNode {
  const [messages, setMessages] = useState<Message[]>(() => {
    // Initialize with agent's questions
    const initialMessages: Message[] = [{
      id: '1',
      role: 'agent',
      content: `Hello! I'm the ${agentRole} agent. Before I create the ${artifactType.replace('_', ' ')} document, I'd like to understand your project better. Let me ask you a few questions:\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join('\n\n')}`,
      timestamp: new Date()
    }];
    return initialMessages;
  });
  
  const [currentInput, setCurrentInput] = useState('');
  const [answeredQuestions, setAnsweredQuestions] = useState<ClarificationQA[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isSending, setIsSending] = useState(false);

  const handleSend = async (): Promise<void> => {
    if (!currentInput.trim() || isSending) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: currentInput.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setCurrentInput('');
    setIsSending(true);

    // Record the answer
    if (currentQuestionIndex < questions.length) {
      const qa: ClarificationQA = {
        question: questions[currentQuestionIndex],
        answer: currentInput.trim(),
        category: categorizeQuestion(questions[currentQuestionIndex])
      };
      setAnsweredQuestions(prev => [...prev, qa]);
    }

    // Check if we have more questions
    const nextIndex = currentQuestionIndex + 1;
    setCurrentQuestionIndex(nextIndex);

    if (nextIndex < questions.length) {
      // Ask the next question
      setTimeout(() => {
        const nextQuestion = questions[nextIndex];
        const agentResponse: Message = {
          id: (Date.now() + 1).toString(),
          role: 'agent',
          content: `Thank you for that information! ${nextIndex + 1}. ${nextQuestion}`,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, agentResponse]);
        setIsSending(false);
      }, 500);
    } else if (onSendMessage) {
      // Use interactive mode for follow-up
      try {
        const response = await onSendMessage(currentInput.trim());
        const agentResponse: Message = {
          id: (Date.now() + 1).toString(),
          role: 'agent',
          content: response,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, agentResponse]);
      } catch (err) {
        console.error('Failed to get response:', err);
      }
      setIsSending(false);
    } else {
      // All questions answered
      const agentResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'agent',
        content: `Excellent! I now have all the information I need to create a comprehensive ${artifactType.replace('_', ' ')} document for your project. Click "Generate Document" when you're ready, or continue chatting if you have more details to add.`,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, agentResponse]);
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const allQuestionsAnswered = currentQuestionIndex >= questions.length;

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-primary/10">
              <MessageSquare className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg">{agentRole} Agent</CardTitle>
              <CardDescription>
                Gathering requirements for {artifactType.replace('_', ' ')}
              </CardDescription>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onCancel}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        
        {/* Progress indicator */}
        <div className="flex items-center gap-2 mt-4">
          <span className="text-sm text-muted-foreground">Progress:</span>
          <div className="flex gap-1">
            {questions.map((_, i) => (
              <div
                key={i}
                className={cn(
                  'h-2 w-8 rounded-full transition-colors',
                  i < currentQuestionIndex 
                    ? 'bg-green-500' 
                    : i === currentQuestionIndex 
                    ? 'bg-primary' 
                    : 'bg-muted'
                )}
              />
            ))}
          </div>
          <span className="text-sm text-muted-foreground">
            {Math.min(currentQuestionIndex, questions.length)}/{questions.length}
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {/* Chat messages */}
        <ScrollArea className="h-[400px] p-4">
          <div className="space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  'flex gap-3',
                  message.role === 'user' ? 'flex-row-reverse' : ''
                )}
              >
                <div className={cn(
                  'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center',
                  message.role === 'user' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'bg-muted'
                )}>
                  {message.role === 'user' ? (
                    <User className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </div>
                <div className={cn(
                  'flex-1 max-w-[80%] rounded-lg px-4 py-3',
                  message.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted'
                )}>
                  <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                  <span className="text-xs opacity-70 mt-1 block">
                    {message.timestamp.toLocaleTimeString([], { 
                      hour: '2-digit', 
                      minute: '2-digit' 
                    })}
                  </span>
                </div>
              </div>
            ))}
            
            {isSending && (
              <div className="flex gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="bg-muted rounded-lg px-4 py-3">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Input area */}
        <div className="border-t p-4 space-y-3">
          <div className="flex gap-2">
            <Textarea
              placeholder={
                allQuestionsAnswered
                  ? "Add any additional details or click Generate..."
                  : "Type your answer..."
              }
              value={currentInput}
              onChange={(e) => setCurrentInput(e.target.value)}
              onKeyDown={handleKeyDown}
              className="min-h-[60px] resize-none"
              disabled={isSending || isLoading}
            />
            <Button
              onClick={handleSend}
              disabled={!currentInput.trim() || isSending || isLoading}
              className="self-end"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
          
          {/* Action buttons */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              {allQuestionsAnswered && (
                <Badge variant="outline" className="text-green-600 border-green-600">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Ready to generate
                </Badge>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onCancel} disabled={isLoading}>
                Cancel
              </Button>
              <Button
                onClick={() => onComplete(answeredQuestions)}
                disabled={answeredQuestions.length === 0 || isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    Generate Document
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export type { ClarificationQA };
