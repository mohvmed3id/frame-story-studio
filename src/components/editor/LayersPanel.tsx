import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ChevronUp,
  ChevronDown,
  Pencil,
  Check,
  Type,
  Image as ImageIcon,
  Star,
  Square,
  Sparkles,
  User,
  GripVertical,
} from 'lucide-react';
import type { EditorLayerItem, FrameElementRole } from '../../types';

interface LayersPanelProps {
  layers: EditorLayerItem[];
  selectedFrameId: string | null;
  onSelect: (frameId: string) => void;
  onRename: (frameId: string, newName: string) => void;
  onToggleVisible: (frameId: string) => void;
  onToggleLock: (frameId: string) => void;
  onMoveUp: (frameId: string) => void;
  onMoveDown: (frameId: string) => void;
  onReorder: (fromFrameId: string, toFrameId: string) => void;
  onDelete: (frameId: string) => void;
}

function RoleIcon({ role }: { role: FrameElementRole }) {
  switch (role) {
    case 'story-card':
      return <Sparkles className="w-3.5 h-3.5 text-[#00e054]" />;
    case 'poster':
      return <ImageIcon className="w-3.5 h-3.5 text-[#40bcf4]" />;
    case 'avatar':
      return <User className="w-3.5 h-3.5 text-teal-400" />;
    case 'stars':
      return <Star className="w-3.5 h-3.5 text-[#00e054]" />;
    case 'branding':
      return <Sparkles className="w-3.5 h-3.5 text-[#ff8000]" />;
    case 'card':
    case 'decoration':
      return <Square className="w-3.5 h-3.5 text-violet-400" />;
    default:
      return <Type className="w-3.5 h-3.5 text-slate-300" />;
  }
}

export function LayersPanel({
  layers,
  selectedFrameId,
  onSelect,
  onRename,
  onToggleVisible,
  onToggleLock,
  onMoveUp,
  onMoveDown,
  onReorder,
  onDelete,
}: LayersPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Display top-most layer first
  const ordered = [...layers].sort((a, b) => b.zIndex - a.zIndex);

  const commitRename = (frameId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRename(frameId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Layers ({layers.length})
        </span>
        <span className="text-[10px] text-slate-500">Top to Bottom</span>
      </div>

      {ordered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
          Canvas is empty. Add elements or pick a template.
        </div>
      ) : (
        <div className="space-y-1.5">
          {ordered.map((layer, idx) => {
            const isSelected = layer.frameId === selectedFrameId;
            const isEditing = editingId === layer.frameId;

            return (
              <div
                key={layer.frameId}
                draggable={!isEditing}
                onDragStart={() => setDraggedId(layer.frameId)}
                onDragOver={(e: React.DragEvent) => e.preventDefault()}
                onDrop={() => {
                  if (draggedId && draggedId !== layer.frameId) {
                    onReorder(draggedId, layer.frameId);
                  }
                  setDraggedId(null);
                }}
                onClick={() => onSelect(layer.frameId)}
                className={`group flex items-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#00e054]/60 bg-[#00e054]/10 text-white'
                    : 'border-slate-800/80 bg-[#0b0f17]/70 text-slate-300 hover:border-slate-700 hover:bg-[#121926]'
                } ${!layer.visible ? 'opacity-55' : ''}`}
              >
                <GripVertical className="w-3.5 h-3.5 text-slate-600 shrink-0 cursor-grab" />
                <span className="shrink-0">
                  <RoleIcon role={layer.role} />
                </span>

                <div className="flex-1 min-w-0">
                  {isEditing ? (
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(layer.frameId);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onBlur={() => commitRename(layer.frameId)}
                        className="w-full rounded bg-[#0b0f17] border border-[#00e054] px-1.5 py-0.5 text-xs text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(layer.frameId)}
                        className="text-[#00e054]"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingId(layer.frameId);
                        setDraftName(layer.name);
                      }}
                      className="truncate font-medium"
                      title="Double-click to rename"
                    >
                      {layer.name}
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="hidden group-hover:flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(layer.frameId);
                        setDraftName(layer.name);
                      }}
                      className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800"
                      title="Rename layer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveUp(layer.frameId)}
                      className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25"
                      title="Bring forward"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === ordered.length - 1}
                      onClick={() => onMoveDown(layer.frameId)}
                      className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25"
                      title="Send backward"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleVisible(layer.frameId)}
                    className={`p-0.5 rounded hover:bg-slate-800 ${
                      layer.visible ? 'text-slate-400 hover:text-white' : 'text-amber-400'
                    }`}
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLock(layer.frameId)}
                    className={`p-0.5 rounded hover:bg-slate-800 ${
                      layer.locked ? 'text-[#ff8000]' : 'text-slate-400 hover:text-white'
                    }`}
                    title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(layer.frameId)}
                    className="p-0.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
                    title="Delete layer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
