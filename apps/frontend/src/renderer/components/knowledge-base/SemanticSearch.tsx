/**
 * Semantic Search Component
 *
 * Provides natural language search over knowledge base using vector embeddings.
 * Displays results with relevance scores and allows filtering by category.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { Search, Loader2, AlertCircle, FileText, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface SearchResult {
  content: string;
  section?: string;
  category: string;
  title: string;
  similarity: number;
  filePath?: string;
}

interface SemanticSearchProps {
  projectId?: string;
  onOpenDocument?: (category: string, title: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  'prd': 'Product Requirements',
  'requirements': 'Requirements',
  'data': 'Data Models',
  'ui-ux': 'UI/UX',
  'decisions': 'Decisions',
  'tasks': 'Tasks',
  'bmad': 'BMAD'
};

const CATEGORY_COLORS: Record<string, string> = {
  'prd': 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  'requirements': 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  'data': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  'ui-ux': 'bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200',
  'decisions': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
  'tasks': 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200',
  'bmad': 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200'
};

export function SemanticSearch({ projectId, onOpenDocument }: SemanticSearchProps): React.ReactElement {
  const { t } = useTranslation(['common', 'kb']);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [searchStatus, setSearchStatus] = useState<{
    available: boolean;
    embeddingProvider?: string;
    supabaseConfigured: boolean;
  } | null>(null);

  // Load search status on mount
  useEffect(() => {
    const loadStatus = async () => {
      try {
        const result = await window.electron.invoke('kb:searchStatus');
        if (result.success) {
          setSearchStatus(result.data);
        }
      } catch (err) {
        console.error('Failed to load search status:', err);
      }
    };
    loadStatus();
  }, []);

  // Perform search
  const handleSearch = useCallback(async () => {
    if (!query.trim()) {
      setResults([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let result;
      
      if (selectedCategories.length === 0) {
        // Search all categories
        result = await window.electron.invoke('kb:search', query, {
          limit: 20,
          threshold: 0.7,
          projectId
        });
      } else if (selectedCategories.length === 1) {
        // Search single category
        result = await window.electron.invoke('kb:searchByCategory', query, selectedCategories[0], {
          limit: 20,
          threshold: 0.7,
          projectId
        });
      } else {
        // Search multiple categories
        result = await window.electron.invoke('kb:searchMultipleCategories', query, selectedCategories, {
          limit: 20,
          threshold: 0.7,
          projectId
        });
      }

      if (result.success) {
        setResults(result.data || []);
      } else {
        setError(result.error || 'Search failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  }, [query, selectedCategories, projectId]);

  // Handle category toggle
  const toggleCategory = useCallback((category: string) => {
    setSelectedCategories(prev =>
      prev.includes(category)
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  }, []);

  // Handle result click
  const handleResultClick = useCallback((result: SearchResult) => {
    if (onOpenDocument) {
      onOpenDocument(result.category, result.title);
    }
  }, [onOpenDocument]);

  // Search on Enter key
  const handleKeyPress = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  }, [handleSearch]);

  // Show configuration required message
  if (searchStatus && !searchStatus.available) {
    return (
      <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0" />
          <div>
            <h3 className="font-medium text-yellow-900 dark:text-yellow-200">
              Semantic Search Not Available
            </h3>
            <p className="mt-1 text-sm text-yellow-800 dark:text-yellow-300">
              {!searchStatus.supabaseConfigured
                ? 'Configure Supabase credentials in Settings to enable vector search.'
                : !searchStatus.embeddingProvider
                ? 'Set OPENAI_API_KEY or ANTHROPIC_API_KEY to enable embedding generation.'
                : 'Semantic search is not properly configured.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search Header */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">
          {t('kb:semanticSearch.title', 'Semantic Search')}
        </h2>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={t('kb:semanticSearch.placeholder', 'Ask a question about your project...')}
            className="w-full pl-10 pr-24 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={handleSearch}
            disabled={loading || !query.trim()}
            className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white text-sm rounded-md transition-colors"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              t('common:search', 'Search')
            )}
          </button>
        </div>

        {/* Category Filters */}
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <button
              key={key}
              onClick={() => toggleCategory(key)}
              className={`px-3 py-1 text-xs rounded-full transition-colors ${
                selectedCategories.includes(key)
                  ? CATEGORY_COLORS[key]
                  : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search Info */}
        {searchStatus && (
          <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {t('kb:semanticSearch.provider', 'Using {{provider}} embeddings', {
              provider: searchStatus.embeddingProvider || 'unknown'
            })}
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="font-medium text-red-900 dark:text-red-200">
                  {t('common:error', 'Error')}
                </h3>
                <p className="mt-1 text-sm text-red-800 dark:text-red-300">{error}</p>
              </div>
            </div>
          </div>
        )}

        {results.length === 0 && query && !loading && !error && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>{t('kb:semanticSearch.noResults', 'No results found')}</p>
            <p className="text-sm mt-1">
              {t('kb:semanticSearch.noResultsHint', 'Try different keywords or adjust category filters')}
            </p>
          </div>
        )}

        {results.length > 0 && (
          <>
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              {t('kb:semanticSearch.resultsCount', '{{count}} results found', { count: results.length })}
            </div>

            {results.map((result, index) => (
              <div
                key={index}
                onClick={() => handleResultClick(result)}
                className="p-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg hover:border-blue-500 dark:hover:border-blue-400 cursor-pointer transition-colors group"
              >
                {/* Result Header */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <FileText className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <div className="font-medium text-gray-900 dark:text-gray-100 truncate">
                      {result.title}
                    </div>
                    {result.section && (
                      <>
                        <ChevronRight className="w-3 h-3 text-gray-400 flex-shrink-0" />
                        <div className="text-sm text-gray-600 dark:text-gray-400 truncate">
                          {result.section}
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className={`px-2 py-0.5 text-xs rounded-full ${CATEGORY_COLORS[result.category]}`}>
                      {CATEGORY_LABELS[result.category] || result.category}
                    </span>
                    <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      {Math.round(result.similarity * 100)}%
                    </div>
                  </div>
                </div>

                {/* Result Content */}
                <p className="text-sm text-gray-700 dark:text-gray-300 line-clamp-3">
                  {result.content}
                </p>

                {/* Hover Indicator */}
                <div className="mt-2 text-xs text-blue-600 dark:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
                  {t('common:clickToOpen', 'Click to open')} →
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

export default SemanticSearch;
