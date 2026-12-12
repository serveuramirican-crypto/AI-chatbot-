import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Link,
  History,
  Plus,
  MoreHorizontal,
  X,
  Trash2,
  MousePointerClick,
  SaveAll,
  Braces,
  Check,
} from 'lucide-react';
import { NodeButton } from './MessageNode';
import {
  fetchWorkflowVariables,
  createWorkflowVariable,
  normalizeVariableName,
} from '@/lib/setStore';
import type { WorkflowVariable } from '@/types/setNode';

interface MessageSettingsPanelProps {
  variants: string[];
  waitForInput: boolean;
  saveEntireReply: boolean;
  captureVariable?: string;
  buttons: NodeButton[];
  workflowVariables?: string[];
  workflowId?: string;
  onChangeVariants: (variants: string[]) => void;
  onChangeWait: (wait: boolean) => void;
  onChangeSaveReply: (save: boolean) => void;
  onChangeCaptureVariable?: (val: string) => void;
  onChangeButtons: (buttons: NodeButton[]) => void;
  onDelete?: () => void;
}

const DEFAULT_CAPTURE_VARS = ['last_utterance', 'name', 'email', 'phone'];

export default function MessageSettingsPanel({
  variants,
  waitForInput,
  saveEntireReply,
  captureVariable,
  buttons,
  workflowVariables = [],
  workflowId,
  onChangeVariants,
  onChangeWait,
  onChangeSaveReply,
  onChangeCaptureVariable,
  onChangeButtons,
  onDelete,
}: MessageSettingsPanelProps) {
  const [dbVariables, setDbVariables] = useState<WorkflowVariable[]>([]);
  const [isCreatingVar, setIsCreatingVar] = useState(false);
  const [newVarInput, setNewVarInput] = useState('');
  const [activeVarMenu, setActiveVarMenu] = useState<{
    index: number;
    query: string;
    replaceStart: number;
    replaceEnd: number;
  } | null>(null);
  const textareaRefs = useRef<(HTMLTextAreaElement | null)[]>([]);

  useEffect(() => {
    let mounted = true;
    fetchWorkflowVariables(workflowId).then((vars) => {
      if (mounted) setDbVariables(vars);
    });
    return () => {
      mounted = false;
    };
  }, [workflowId]);

  const cleanCaptureVariable = normalizeVariableName(captureVariable) || 'last_utterance';

  // Deduplicated variable names combining Supabase, canvas nodes, and defaults
  const availableVariables = useMemo(() => {
    const map = new Map<string, string>();
    const addName = (raw: string | undefined) => {
      const clean = normalizeVariableName(raw);
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!map.has(lower)) {
        map.set(lower, clean);
      }
    };
    workflowVariables.forEach(addName);
    if (captureVariable) addName(captureVariable);
    dbVariables.forEach((v) => addName(v.name));
    DEFAULT_CAPTURE_VARS.forEach(addName);
    return Array.from(map.values());
  }, [dbVariables, workflowVariables, captureVariable]);

  // ── Variant handlers ────────────────────────────────────────────────────────
  const detectVariableTrigger = (index: number, value: string, cursorPos?: number) => {
    const pos = cursorPos ?? value.length;
    const beforeCursor = value.slice(0, pos);

    // Case 1: User typed "{}" and cursor is right after "}"
    if (beforeCursor.endsWith('{}')) {
      setActiveVarMenu({
        index,
        query: '',
        replaceStart: pos - 2,
        replaceEnd: pos,
      });
      return;
    }

    // Case 2: User typed "{" or "{partial_name" (and handle auto-closed "}" right after cursor)
    const match = beforeCursor.match(/\{([a-zA-Z0-9_-]*)$/);
    if (match) {
      const hasClosingBraceAfter = value[pos] === '}';
      setActiveVarMenu({
        index,
        query: match[1] || '',
        replaceStart: pos - match[0].length,
        replaceEnd: hasClosingBraceAfter ? pos + 1 : pos,
      });
    } else if (activeVarMenu?.index === index) {
      setActiveVarMenu(null);
    }
  };

  const handleVariantChange = (index: number, value: string, cursorPos?: number) => {
    const next = [...variants];
    next[index] = value;
    onChangeVariants(next);
    detectVariableTrigger(index, value, cursorPos);
  };

  const insertVariableIntoVariant = (varName: string) => {
    if (!activeVarMenu) return;
    const { index, replaceStart, replaceEnd } = activeVarMenu;
    const currentText = variants[index] ?? '';
    const token = `{${varName}}`;
    const nextText =
      currentText.slice(0, replaceStart) + token + currentText.slice(replaceEnd);

    const next = [...variants];
    next[index] = nextText;
    onChangeVariants(next);
    setActiveVarMenu(null);

    const nextCursor = replaceStart + token.length;
    requestAnimationFrame(() => {
      const el = textareaRefs.current[index];
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const openToolbarVariableMenu = () => {
    const targetIdx = 0;
    const el = textareaRefs.current[targetIdx];
    const currentText = variants[targetIdx] ?? '';
    const cursorPos = el ? (el.selectionStart ?? currentText.length) : currentText.length;
    setActiveVarMenu({
      index: targetIdx,
      query: '',
      replaceStart: cursorPos,
      replaceEnd: el ? (el.selectionEnd ?? cursorPos) : cursorPos,
    });
  };

  const handleCreateInlineVariable = async () => {
    const cleanName = normalizeVariableName(newVarInput);
    if (!cleanName) return;

    const alreadyExists = dbVariables.some(
      (v) => v.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (!alreadyExists) {
      const created = await createWorkflowVariable(
        cleanName,
        'string',
        'Captured from Message node',
        '',
        workflowId
      );
      if (created) {
        setDbVariables((prev) => [...prev, created]);
      }
    }

    if (onChangeCaptureVariable) {
      onChangeCaptureVariable(cleanName);
    }
    setNewVarInput('');
    setIsCreatingVar(false);
  };

  const addVariant = () => onChangeVariants([...variants, '']);

  const removeVariant = (index: number) => {
    if (variants.length > 1) {
      onChangeVariants(variants.filter((_, i) => i !== index));
    }
  };

  // ── Button handlers ─────────────────────────────────────────────────────────
  const addButton = () => {
    const newBtn: NodeButton = {
      id: `btn_${Date.now()}`,
      label: `Button ${buttons.length + 1}`,
    };
    onChangeButtons([...buttons, newBtn]);
  };

  const updateButtonLabel = (id: string, label: string) => {
    onChangeButtons(buttons.map((b) => (b.id === id ? { ...b, label } : b)));
  };

  const removeButton = (id: string) => {
    onChangeButtons(buttons.filter((b) => b.id !== id));
  };

  const toggleSaveAsContext = (id: string, value: boolean) => {
    onChangeButtons(buttons.map((b) => (b.id === id ? { ...b, saveAsContext: value } : b)));
  };

  return (
    <div
      className="absolute right-4 top-4 bottom-4 w-96 bg-white rounded-xl shadow-xl border border-gray-200 flex flex-col z-50"
      onClick={(e) => {
        e.stopPropagation();
        setActiveVarMenu(null);
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <h2 className="text-lg font-semibold text-gray-900">Message</h2>
        <div className="flex items-center gap-1">
          {onDelete && (
            <button
              onClick={onDelete}
              className="p-1 hover:bg-red-50 hover:text-red-600 rounded-md text-gray-500 transition-colors"
              title="Delete Node"
            >
              <Trash2 size={18} />
            </button>
          )}
          <button className="p-1 hover:bg-gray-100 rounded-md text-gray-500">
            <MoreHorizontal size={20} />
          </button>
        </div>
      </div>

      <div className="p-4 flex-1 overflow-y-auto space-y-0">
        {/* Tabs */}
        <div className="flex bg-gray-100 p-1 rounded-lg mb-4">
          <button className="flex-1 bg-white shadow-sm py-1.5 text-sm font-medium rounded-md text-gray-900">Scripted</button>
          <button className="flex-1 py-1.5 text-sm font-medium text-gray-500 hover:text-gray-900">Prompt</button>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 text-gray-500 mb-3 px-1">
          <Play size={16} className="cursor-pointer hover:text-gray-900" />
          <div className="w-px h-4 bg-gray-300 mx-1" />
          <Bold size={16} className="cursor-pointer hover:text-gray-900" />
          <Italic size={16} className="cursor-pointer hover:text-gray-900" />
          <Underline size={16} className="cursor-pointer hover:text-gray-900" />
          <Strikethrough size={16} className="cursor-pointer hover:text-gray-900" />
          <Link size={16} className="cursor-pointer hover:text-gray-900 mx-1" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (activeVarMenu?.index === 0) {
                setActiveVarMenu(null);
              } else {
                openToolbarVariableMenu();
              }
            }}
            title="Insert variable ({var})"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 hover:bg-purple-100 text-purple-600 text-[11px] font-mono font-semibold transition-colors"
          >
            <Braces size={12} />
            <span>var</span>
          </button>
          <History size={16} className="cursor-pointer hover:text-gray-900 ml-auto" />
        </div>

        {/* Variants */}
        <div className="space-y-3 mb-4">
          {variants.map((variant, index) => {
            const showVarAutocomplete = activeVarMenu?.index === index;
            const filteredVars = showVarAutocomplete
              ? availableVariables.filter((v) =>
                v.toLowerCase().includes(activeVarMenu.query.toLowerCase())
              )
              : [];

            return (
              <div key={index} className="relative group">
                <textarea
                  ref={(el) => {
                    textareaRefs.current[index] = el;
                  }}
                  value={variant}
                  onChange={(e) =>
                    handleVariantChange(index, e.target.value, e.target.selectionStart ?? undefined)
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    detectVariableTrigger(index, variant, e.currentTarget.selectionStart ?? undefined);
                  }}
                  onKeyUp={(e) =>
                    detectVariableTrigger(index, e.currentTarget.value, e.currentTarget.selectionStart ?? undefined)
                  }
                  placeholder="Enter message (type { or {} to choose a variable)"
                  className="w-full min-h-[100px] p-3 border border-gray-200 rounded-lg text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                />
                {variants.length > 1 && (
                  <button
                    onClick={() => removeVariant(index)}
                    className="absolute top-2 right-2 p-1 bg-white text-red-500 hover:bg-red-50 rounded-md opacity-0 group-hover:opacity-100 transition-opacity shadow-sm border border-gray-100"
                  >
                    <X size={14} />
                  </button>
                )}

                {showVarAutocomplete && (
                  <div
                    className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-xl border border-gray-200 z-50 p-1 max-h-44 overflow-y-auto"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      <span>Insert Variable</span>
                      <button
                        type="button"
                        onClick={() => setActiveVarMenu(null)}
                        className="text-gray-400 hover:text-gray-700"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    {filteredVars.length === 0 ? (
                      <p className="px-2 py-1.5 text-xs text-gray-400 italic">
                        No matching variables
                      </p>
                    ) : (
                      filteredVars.map((varName) => (
                        <button
                          key={varName}
                          type="button"
                          onClick={() => insertVariableIntoVariant(varName)}
                          className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-purple-50 flex items-center justify-between text-xs text-gray-700 transition-colors"
                        >
                          <span className="font-mono font-semibold text-purple-700">
                            {"{" + varName + "}"}
                          </span>
                          <span className="text-[10px] text-gray-400">variable</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Variants footer */}
        <div className="flex items-center justify-between py-3 border-t border-gray-100">
          <span className="text-sm font-medium text-gray-700">Variants</span>
          <button onClick={addVariant} className="text-gray-500 hover:text-gray-900">
            <Plus size={20} />
          </button>
        </div>

        {/* ── Buttons Section ─────────────────────────────────────────────── */}
        <div className="border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <MousePointerClick size={15} className="text-blue-500" />
              <span className="text-sm font-medium text-gray-700">Buttons</span>
            </div>
            <button
              onClick={addButton}
              className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium transition-colors"
            >
              <Plus size={14} />
              Add
            </button>
          </div>

          {buttons.length === 0 ? (
            <p className="text-xs text-gray-400 italic py-2 text-center">
              No buttons yet — add one to create branching paths.
            </p>
          ) : (
            <div className="space-y-2">
              {buttons.map((btn) => (
                <div
                  key={btn.id}
                  className={`flex flex-col rounded-lg border px-2 py-1.5 transition-colors ${btn.saveAsContext
                      ? 'border-indigo-200 bg-indigo-50/60'
                      : 'border-blue-100 bg-blue-50/60'
                    }`}
                >
                  {/* Button label row */}
                  <div className="flex items-center gap-2">
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${btn.saveAsContext ? 'bg-indigo-100 text-indigo-500' : 'bg-blue-100 text-blue-500'
                      }`}>
                      <MousePointerClick size={11} />
                    </span>
                    <input
                      type="text"
                      value={btn.label}
                      onChange={(e) => updateButtonLabel(btn.id, e.target.value)}
                      className="flex-1 bg-transparent text-sm text-gray-800 outline-none focus:ring-1 focus:ring-blue-400 rounded px-1 py-0.5"
                      placeholder="Button label"
                    />
                    <button
                      onClick={() => removeButton(btn.id)}
                      className="shrink-0 p-0.5 text-gray-400 hover:text-red-500 transition-colors rounded"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  {/* Save as context toggle */}
                  <label className="mt-1.5 flex cursor-pointer items-center gap-2 pl-7">
                    <div className="relative">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={!!btn.saveAsContext}
                        onChange={(e) => toggleSaveAsContext(btn.id, e.target.checked)}
                      />
                      <div className="w-7 h-4 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-500" />
                    </div>
                    <span className={`text-[11px] font-medium ${btn.saveAsContext ? 'text-indigo-600' : 'text-gray-400'
                      }`}>
                      Save as context
                    </span>
                    {btn.saveAsContext && (
                      <SaveAll size={11} className="text-indigo-400 shrink-0" />
                    )}
                  </label>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Wait for Input Toggle */}
        <div className="flex items-center justify-between py-4 border-t border-gray-100 mt-3">
          <span className="text-sm font-medium text-gray-700">Wait for user input</span>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={waitForInput}
              onChange={(e) => onChangeWait(e.target.checked)}
            />
            <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-green-500" />
          </label>
        </div>

        {/* Save Entire Reply Toggle — only shown when waitForInput is enabled */}
        {waitForInput && (
          <div className="flex flex-col border-t border-gray-100 py-3 mt-2">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <SaveAll size={14} className="text-indigo-500 shrink-0" />
                <div>
                  <span className="text-sm font-medium text-gray-700">Capture User Reply</span>
                  <p className="text-[11px] text-gray-400 leading-tight mt-0.5">
                    Save the user&apos;s answer as a variable
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-3">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={saveEntireReply}
                  onChange={(e) => onChangeSaveReply(e.target.checked)}
                />
                <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500" />
              </label>
            </div>

            {saveEntireReply && (
              <div className="mt-1 bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
                <label className="block text-xs font-medium text-gray-700">Save entire reply to...</label>
                <div className="relative">
                  <select
                    className="w-full bg-white border border-gray-200 rounded-md py-1.5 px-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={cleanCaptureVariable}
                    onChange={(e) => {
                      if (e.target.value === 'create_new') {
                        setIsCreatingVar(true);
                      } else if (onChangeCaptureVariable) {
                        setIsCreatingVar(false);
                        onChangeCaptureVariable(e.target.value);
                      }
                    }}
                  >
                    {availableVariables.map((vName) => (
                      <option key={vName} value={vName}>
                        {vName}
                      </option>
                    ))}
                    <option value="create_new" className="font-medium text-blue-600">
                      + Create variable...
                    </option>
                  </select>
                </div>

                {isCreatingVar && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={newVarInput}
                      onChange={(e) => setNewVarInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateInlineVariable();
                        }
                      }}
                      placeholder="e.g. NYAAH or customer_name"
                      autoFocus
                      className="flex-1 bg-white border border-blue-300 rounded-md px-2 py-1 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineVariable}
                      disabled={!normalizeVariableName(newVarInput)}
                      className="p-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors"
                      title="Save variable"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingVar(false);
                        setNewVarInput('');
                      }}
                      className="p-1.5 rounded-md bg-white border border-gray-200 text-gray-500 hover:text-gray-800 transition-colors"
                      title="Cancel"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
