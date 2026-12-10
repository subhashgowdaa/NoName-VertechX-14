import React, { useState } from 'react';
import { BookOpen, FileText, Lock, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { ghostPaperApi } from '../services/api';
import { IconTooltip } from './IconTooltip';
import type { QuestionItem, QuestionPaper, QuestionTopic } from '../types/ghostPaper';

interface QuestionPapersViewProps {
  papers: QuestionPaper[];
  topics: QuestionTopic[];
  questions: QuestionItem[];
  totalRegisteredQuestions: number;
  onAfterAction: () => Promise<void>;
}

export const QuestionPapersView: React.FC<QuestionPapersViewProps> = ({
  papers,
  topics,
  questions,
  totalRegisteredQuestions,
  onAfterAction,
}) => {
  const [search, setSearch] = useState('');
  const [selectedPaper, setSelectedPaper] = useState<QuestionPaper | null>(null);

  // Modals
  const [showTopicModal, setShowTopicModal] = useState(false);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [showCompileModal, setShowCompileModal] = useState(false);

  // Topic form
  const [topicCode, setTopicCode] = useState('');
  const [topicName, setTopicName] = useState('');
  const [topicDescription, setTopicDescription] = useState('');

  // Question form
  const [qTopicId, setQTopicId] = useState('');
  const [qDifficulty, setQDifficulty] = useState<'foundational' | 'applied' | 'analytical'>(
    'applied'
  );
  const [qText, setQText] = useState('');

  // Compile paper form
  const [subject, setSubject] = useState('');
  const [examCode, setExamCode] = useState('');
  const [questionCount, setQuestionCount] = useState(90);
  const [durationMinutes, setDurationMinutes] = useState(180);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredPapers = papers.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.id.toLowerCase().includes(q) ||
      p.subject.toLowerCase().includes(q) ||
      p.examCode.toLowerCase().includes(q)
    );
  });

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicName.trim()) {
      setFormError('Topic domain name is required.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await ghostPaperApi.createTopic({
        code: topicCode.trim() || undefined,
        name: topicName.trim(),
        description: topicDescription.trim() || undefined,
      });
      setTopicCode('');
      setTopicName('');
      setTopicDescription('');
      setQTopicId(res.topic.id);
      setShowTopicModal(false);
      await onAfterAction();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create topic.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTopicId = qTopicId || topics[0]?.id;
    if (!targetTopicId) {
      setFormError('Register a curriculum topic first.');
      return;
    }
    const lines = qText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setFormError('Enter at least one question prompt.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await ghostPaperApi.addQuestions({
        topicId: targetTopicId,
        difficulty: qDifficulty,
        bulkPrompts: lines,
      });
      setQText('');
      setShowQuestionModal(false);
      await onAfterAction();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to insert questions.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompilePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !examCode.trim()) {
      setFormError('Examination subject and code are required.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await ghostPaperApi.generatePaper({
        subject: subject.trim(),
        examCode: examCode.trim(),
        questionCount,
        durationMinutes,
      });
      setSubject('');
      setExamCode('');
      setShowCompileModal(false);
      await onAfterAction();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to compile paper.');
    } finally {
      setSubmitting(false);
    }
  };

  const openQuestionModal = () => {
    setFormError(null);
    if (!qTopicId && topics[0]) {
      setQTopicId(topics[0].id);
    }
    setShowQuestionModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Question Bank &amp; Sealed Examination Papers
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {papers.length} compiled paper{papers.length === 1 ? '' : 's'} ·{' '}
              {totalRegisteredQuestions.toLocaleString()} registered question
              {totalRegisteredQuestions === 1 ? '' : 's'} across {topics.length} topic
              {topics.length === 1 ? '' : 's'}
            </p>
          </div>
          <IconTooltip
            label="Cipher and round-robin assembly info"
            position="bottom"
            description="Round-robin compilation balances questions across active topics and seals the manifest with AES-256-GCM."
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </IconTooltip>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search paper ID or subject..."
              aria-label="Search question papers"
              className="h-9 pl-9 pr-3 w-52 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowTopicModal(true);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Add Topic</span>
          </button>

          <button
            type="button"
            onClick={openQuestionModal}
            disabled={topics.length === 0}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-lime-50 hover:border-[#1BE32C] disabled:opacity-40 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Add Questions</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setQuestionCount(Math.min(90, Math.max(1, totalRegisteredQuestions)));
              setShowCompileModal(true);
            }}
            disabled={totalRegisteredQuestions === 0}
            className="h-9 px-3.5 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] disabled:opacity-40 text-xs font-semibold text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Compile Paper</span>
          </button>
        </div>
      </div>

      {/* Compiled Papers Grid */}
      {filteredPapers.length === 0 ? (
        <div className="gp-section-pop bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 shadow-xs">
          <div className="text-sm font-semibold text-slate-900">
            {papers.length === 0
              ? 'No examination papers compiled yet'
              : 'No question papers match your search'}
          </div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            {topics.length === 0
              ? 'Start by adding a curriculum topic, inserting questions, and compiling a balanced AES-256-GCM examination paper.'
              : totalRegisteredQuestions === 0
                ? 'Add questions to your curriculum topics before compiling a paper.'
                : 'Compile a new sealed paper from your registered question pool.'}
          </p>
          {papers.length === 0 && (
            <div className="pt-1 flex justify-center gap-2.5">
              {topics.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setShowTopicModal(true);
                  }}
                  className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Create First Topic
                </button>
              ) : totalRegisteredQuestions === 0 ? (
                <button
                  type="button"
                  onClick={openQuestionModal}
                  className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Add First Questions
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setQuestionCount(Math.min(90, Math.max(1, totalRegisteredQuestions)));
                    setShowCompileModal(true);
                  }}
                  className="h-9 px-4 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer"
                >
                  Compile First Paper
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {filteredPapers.map((paper) => (
            <div
              key={paper.id}
              className="gp-section-pop bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono text-[#15803D] font-semibold">{paper.id}</span>
                  <span className="font-mono font-medium text-slate-600">{paper.examCode}</span>
                </div>

                <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                  {paper.subject}
                </h3>

                <div className="text-xs text-slate-600 space-y-1.5 pt-2 border-t border-slate-200 tabular-nums">
                  <div className="flex justify-between">
                    <span>Questions drawn</span>
                    <span className="font-mono font-medium text-slate-900">
                      {paper.totalQuestions} ({paper.topicCount} topic{paper.topicCount === 1 ? '' : 's'})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Duration</span>
                    <span className="font-mono font-medium text-slate-900">
                      {paper.durationMinutes} min
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Linked release</span>
                    <span className="font-mono font-medium text-slate-900">
                      {paper.releaseId ?? 'Not scheduled'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cipher</span>
                    <span className="font-mono font-semibold text-[#15803D] flex items-center gap-1">
                      <Lock className="w-3 h-3" /> AES-256-GCM
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPaper(paper)}
                className="w-full h-9 rounded-lg border border-slate-300 bg-slate-50 hover:bg-lime-50 hover:border-[#1BE32C] text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#15803D]" />
                <span>Inspect Topic Allocation</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Curriculum Topics Table */}
      <section className="gp-section-pop bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Registered Curriculum Topics ({topics.length})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Balanced round-robin compilation draws evenly across active topics
              </p>
            </div>
            <IconTooltip
              label="Topic distribution logic info"
              position="bottom"
              description="Each registered topic contributes equally during paper compilation so no single subject dominates."
            >
              <BookOpen className="w-3.5 h-3.5" />
            </IconTooltip>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
            {questions.length} items stored
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-600">
                <th className="py-3 px-6 font-semibold">Code</th>
                <th className="py-3 px-4 font-semibold">Topic Domain</th>
                <th className="py-3 px-4 font-semibold">Description</th>
                <th className="py-3 px-6 font-semibold text-right">Questions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {topics.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    No topics registered yet. Click &ldquo;Add Topic&rdquo; to create your first
                    curriculum domain.
                  </td>
                </tr>
              ) : (
                topics.map((topic) => (
                  <tr key={topic.id} className="hover:bg-lime-50/40 transition-colors">
                    <td className="py-2.5 px-6 font-mono font-semibold text-[#15803D]">
                      {topic.code}
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 font-semibold">{topic.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{topic.description || '—'}</td>
                    <td className="py-2.5 px-6 text-right font-mono font-semibold text-[#15803D] tabular-nums">
                      {topic.questionCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Topic Allocation Modal */}
      {selectedPaper && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Manifest for ${selectedPaper.id}`}
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-mono text-xs font-semibold text-[#15803D]">
                  {selectedPaper.id} · {selectedPaper.examCode}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {selectedPaper.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPaper(null)}
                aria-label="Close paper manifest"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-700 bg-lime-50/70 rounded-lg p-3.5 space-y-1">
              <div className="font-semibold text-[#14532D]">Sealed Package Isolation</div>
              <p className="text-slate-600">
                Plaintext questions remain sealed ({selectedPaper.encryptionScheme}) until a
                verified examination centre satisfies trustee quorum and time-window checks.
              </p>
            </div>

            <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto">
              {selectedPaper.topicDistribution.map((item) => (
                <div
                  key={item.topicId}
                  className="py-2 flex items-center justify-between text-xs gap-3"
                >
                  <span className="text-slate-800 font-medium">{item.topicName}</span>
                  <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                    {item.count} question{item.count === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
              <span className="font-mono text-slate-500 truncate max-w-xs">
                {selectedPaper.packageHash}
              </span>
              <button
                type="button"
                onClick={() => setSelectedPaper(null)}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-slate-950 font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Topic Modal */}
      {showTopicModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create curriculum topic"
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateTopic}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Add Curriculum Topic
              </h3>
              <button
                type="button"
                onClick={() => setShowTopicModal(false)}
                aria-label="Close topic modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="topic-code" className="block text-xs font-semibold text-slate-700 mb-1">
                  Topic Code (Optional)
                </label>
                <input
                  id="topic-code"
                  type="text"
                  value={topicCode}
                  onChange={(e) => setTopicCode(e.target.value)}
                  placeholder="e.g. T01"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <div>
                <label htmlFor="topic-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Topic Domain Name
                </label>
                <input
                  id="topic-name"
                  type="text"
                  value={topicName}
                  onChange={(e) => setTopicName(e.target.value)}
                  placeholder="e.g. Applied Cryptography"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <div>
                <label htmlFor="topic-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Description (Optional)
                </label>
                <input
                  id="topic-desc"
                  type="text"
                  value={topicDescription}
                  onChange={(e) => setTopicDescription(e.target.value)}
                  placeholder="Symmetric ciphers, key agreement, and HMAC verification"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTopicModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Topic'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Questions Modal */}
      {showQuestionModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Insert questions into bank"
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleAddQuestions}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Add Questions to Question Bank
              </h3>
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                aria-label="Close question modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="q-topic" className="block text-xs font-semibold text-slate-700 mb-1">
                  Curriculum Topic
                </label>
                <select
                  id="q-topic"
                  value={qTopicId}
                  onChange={(e) => setQTopicId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} · {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="q-diff" className="block text-xs font-semibold text-slate-700 mb-1">
                  Cognitive Level
                </label>
                <select
                  id="q-diff"
                  value={qDifficulty}
                  onChange={(e) =>
                    setQDifficulty(e.target.value as 'foundational' | 'applied' | 'analytical')
                  }
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                >
                  <option value="foundational">Foundational</option>
                  <option value="applied">Applied</option>
                  <option value="analytical">Analytical</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="q-prompts" className="block text-xs font-semibold text-slate-700 mb-1">
                Question Prompts (One question per line for bulk entry)
              </label>
              <textarea
                id="q-prompts"
                rows={5}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder={
                  'Explain why AES-GCM prevents ciphertext malleability without a separate MAC.\nCompare Shamir Secret Sharing against multisignature quorum release.'
                }
                className="w-full p-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowQuestionModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Inserting...' : 'Save Questions'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Compile Paper Modal */}
      {showCompileModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compile sealed examination paper"
          className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCompilePaper}
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Compile Sealed Paper
              </h3>
              <button
                type="button"
                onClick={() => setShowCompileModal(false)}
                aria-label="Close compile modal"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="paper-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                  Examination Subject
                </label>
                <input
                  id="paper-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Information Security & Cryptography"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="paper-code" className="block text-xs font-semibold text-slate-700 mb-1">
                    Exam Code
                  </label>
                  <input
                    id="paper-code"
                    type="text"
                    value={examCode}
                    onChange={(e) => setExamCode(e.target.value)}
                    placeholder="e.g. CS-401"
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                  />
                </div>

                <div>
                  <label htmlFor="paper-qcount" className="block text-xs font-semibold text-slate-700 mb-1">
                    Questions to Draw
                  </label>
                  <input
                    id="paper-qcount"
                    type="number"
                    min={1}
                    max={Math.max(1, totalRegisteredQuestions)}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value) || 1)}
                    className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="paper-duration" className="block text-xs font-semibold text-slate-700 mb-1">
                  Duration (Minutes)
                </label>
                <input
                  id="paper-duration"
                  type="number"
                  min={30}
                  max={360}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 180)}
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:bg-white focus:border-[#16A34A] focus:ring-2 focus:ring-[#1BE32C]/40"
                />
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg"
              >
                {formError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCompileModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#1BE32C] hover:bg-[#17CC26] text-xs font-semibold text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Compiling...' : 'Compile Sealed Paper'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
