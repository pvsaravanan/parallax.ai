"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Plus, ArrowUp, X, FileText, Loader2, Archive, Square } from "lucide-react";

/* --- ICONS --- */
export const Icons = {
    // Using Lucide React for premium, consistent icons
    Plus: Plus,
    ArrowUp: ArrowUp,
    X: X,
    FileText: FileText,
    Loader2: Loader2,
    Archive: Archive,
};

/* --- UTILS --- */
const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

/* --- COMPONENTS --- */

// 1. File Preview Card
export interface AttachedFile {
    id: string;
    file: File;
    type: string;
    preview: string | null;
    uploadStatus: string;
    content?: string;
}

export interface PastedContent {
    id: string;
    content: string;
    timestamp: Date;
}

interface FilePreviewCardProps {
    file: AttachedFile;
    onRemove: (id: string) => void;
}

const FilePreviewCard: React.FC<FilePreviewCardProps> = ({ file, onRemove }) => {
    return (
        <div className={`relative group flex-shrink-0 w-24 h-24 rounded-xl overflow-hidden border border-bg-300 bg-bg-200 animate-fade-in transition-all hover:border-text-400`}>
            <div className="w-full h-full p-3 flex flex-col justify-between">
                <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-bg-300 rounded">
                        <Icons.FileText className="w-4 h-4 text-text-300" />
                    </div>
                    <span className="text-[10px] font-medium text-text-400 uppercase tracking-wider truncate">
                        {file.file.name.split('.').pop()}
                    </span>
                </div>
                <div className="space-y-0.5">
                    <p className="text-xs font-medium text-text-200 truncate" title={file.file.name}>
                        {file.file.name}
                    </p>
                    <p className="text-[10px] text-text-500">
                        {formatFileSize(file.file.size)}
                    </p>
                </div>
            </div>

            {/* Remove Button Overlay */}
            <button
                onClick={() => onRemove(file.id)}
                className="absolute top-1 right-1 p-1 bg-black/50 hover:bg-black/70 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity"
            >
                <Icons.X className="w-3 h-3" />
            </button>

            {/* Upload Status */}
            {file.uploadStatus === 'uploading' && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Icons.Loader2 className="w-5 h-5 text-white animate-spin" />
                </div>
            )}
        </div>
    );
};

// 2. Pasted Content Card
interface PastedContentCardProps {
    content: PastedContent;
    onRemove: (id: string) => void;
}

const PastedContentCard: React.FC<PastedContentCardProps> = ({ content, onRemove }) => {
    return (
        <div className="relative group flex-shrink-0 w-28 h-28 rounded-2xl overflow-hidden border border-[#E5E5E5] dark:border-[#30302E] bg-white dark:bg-[#20201F] animate-fade-in p-3 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            <div className="overflow-hidden w-full">
                <p className="text-[10px] text-[#9CA3AF] leading-[1.4] font-mono break-words whitespace-pre-wrap line-clamp-4 select-none">
                    {content.content}
                </p>
            </div>

            <div className="flex items-center justify-between w-full mt-2">
                <div className="inline-flex items-center justify-center px-1.5 py-[2px] rounded border border-[#E5E5E5] dark:border-[#404040] bg-white dark:bg-transparent">
                    <span className="text-[9px] font-bold text-[#6B7280] dark:text-[#9CA3AF] uppercase tracking-wider font-sans">PASTED</span>
                </div>
            </div>

            <button
                onClick={() => onRemove(content.id)}
                className="absolute top-2 right-2 p-[3px] bg-white dark:bg-[#30302E] border border-[#E5E5E5] dark:border-[#404040] rounded-full text-[#9CA3AF] hover:text-[#6B7280] dark:hover:text-white transition-colors shadow-sm opacity-0 group-hover:opacity-100"
            >
                <Icons.X className="w-2 h-2" />
            </button>
        </div>
    );
};

// 3. Main Chat Input Component
interface ClaudeChatInputProps {
    /** Receives the full prompt: typed text plus attached text files and long pastes. */
    onSendMessage: (text: string) => void;
    onStop?: () => void;
    isStreaming?: boolean;
    disabled?: boolean;
    placeholder?: string;
    /** Extra controls shown left of the send button (e.g. the battle category picker). */
    toolbar?: React.ReactNode;
}

/** Files the models can read: they are inlined into the prompt as text. */
const TEXT_FILE_RE = /\.(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|xml|html?|css|js|jsx|ts|tsx|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|php|sh|sql|toml|ini|log)$/i;
const MAX_FILE_BYTES = 200_000;

export function composePrompt(message: string, files: AttachedFile[], pasted: PastedContent[]): string {
    const parts: string[] = [];
    for (const p of pasted) parts.push(`<pasted>\n${p.content}\n</pasted>`);
    for (const f of files) if (f.content != null) parts.push(`<file name="${f.file.name}">\n${f.content}\n</file>`);
    if (message.trim()) parts.push(message.trim());
    return parts.join("\n\n");
}

export const ClaudeChatInput: React.FC<ClaudeChatInputProps> = ({ onSendMessage, onStop, isStreaming = false, disabled = false, placeholder = "How can I help you today?", toolbar }) => {
    const [message, setMessage] = useState("");
    const [files, setFiles] = useState<AttachedFile[]>([]);
    const [pastedContent, setPastedContent] = useState<PastedContent[]>([]);
    const [isDragging, setIsDragging] = useState(false);
    const [fileError, setFileError] = useState<string | null>(null);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Auto-resize textarea
    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
            textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 384) + "px"; // 96 * 4 = 384px (max-h-96)
        }
    }, [message]);

    // File Handling: read text files locally and inline them; models here take text only.
    const handleFiles = useCallback((newFilesList: FileList | File[]) => {
        setFileError(null);
        for (const file of Array.from(newFilesList)) {
            if (!TEXT_FILE_RE.test(file.name) && !file.type.startsWith("text/")) {
                setFileError(`${file.name}: only text and code files are supported.`);
                continue;
            }
            if (file.size > MAX_FILE_BYTES) {
                setFileError(`${file.name} is larger than ${formatFileSize(MAX_FILE_BYTES)}.`);
                continue;
            }
            const id = Math.random().toString(36).slice(2, 11);
            setFiles(prev => [...prev, { id, file, type: file.type || "text/plain", preview: null, uploadStatus: "uploading" }]);
            file.text().then(
                content => setFiles(prev => prev.map(p => p.id === id ? { ...p, content, uploadStatus: "complete" } : p)),
                () => {
                    setFiles(prev => prev.filter(p => p.id !== id));
                    setFileError(`Could not read ${file.name}.`);
                },
            );
        }
    }, []);

    // Drag & Drop
    const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
    const onDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
    };

    // Paste Handling
    const handlePaste = (e: React.ClipboardEvent) => {
        const items = e.clipboardData.items;
        const pastedFiles: File[] = [];
        for (let i = 0; i < items.length; i++) {
            if (items[i].kind === 'file') {
                const file = items[i].getAsFile();
                if (file) pastedFiles.push(file);
            }
        }

        if (pastedFiles.length > 0) {
            e.preventDefault();
            handleFiles(pastedFiles);
            return;
        }

        // Handle large text paste
        const text = e.clipboardData.getData('text');
        if (text.length > 300) {
            e.preventDefault();
            const snippet = {
                id: Math.random().toString(36).substr(2, 9),
                content: text,
                timestamp: new Date()
            };
            setPastedContent(prev => [...prev, snippet]);
        }
    };

    const filesReady = files.every(f => f.uploadStatus === "complete");
    const hasContent = !!(message.trim() || files.length > 0 || pastedContent.length > 0);
    const canSend = hasContent && filesReady && !disabled && !isStreaming;

    const handleSend = () => {
        if (!canSend) return;
        onSendMessage(composePrompt(message, files, pastedContent));
        setMessage("");
        setFiles([]);
        setPastedContent([]);
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div
            className={`relative w-full max-w-2xl mx-auto transition-all duration-300 font-sans`}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
        >
            {/* Main Container - matching the inspected element structure */}
            <div className={`
                !box-content flex flex-col mx-2 md:mx-0 items-stretch transition-all duration-200 relative z-10 rounded-2xl cursor-text border border-bg-300 dark:border-transparent 
                shadow-[0_0_15px_rgba(0,0,0,0.08)] hover:shadow-[0_0_20px_rgba(0,0,0,0.12)]
                focus-within:shadow-[0_0_25px_rgba(0,0,0,0.15)]
                bg-white dark:bg-[#30302E] font-sans antialiased
            `}>

                <div className="flex flex-col px-3 pt-3 pb-2 gap-2">

                    {/* 1. Artifacts (Files & Pastes) - Rendered ABOVE text input */}
                    {(files.length > 0 || pastedContent.length > 0) && (
                        <div className="flex gap-3 overflow-x-auto custom-scrollbar pb-2 px-1">
                            {pastedContent.map(content => (
                                <PastedContentCard
                                    key={content.id}
                                    content={content}
                                    onRemove={id => setPastedContent(prev => prev.filter(c => c.id !== id))}
                                />
                            ))}
                            {files.map(file => (
                                <FilePreviewCard
                                    key={file.id}
                                    file={file}
                                    onRemove={id => setFiles(prev => prev.filter(f => f.id !== id))}
                                />
                            ))}
                        </div>
                    )}

                    {/* 2. Input Area */}
                    <div className="relative mb-1">
                        <div className="max-h-96 w-full overflow-y-auto custom-scrollbar font-sans break-words transition-opacity duration-200 min-h-[2.5rem] pl-1">
                            <textarea
                                ref={textareaRef}
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                onPaste={handlePaste}
                                onKeyDown={handleKeyDown}
                                placeholder={placeholder}
                                autoComplete="off"
                                autoCorrect="off"
                                spellCheck={false}
                                className="w-full bg-transparent border-0 outline-none text-text-100 text-[16px] placeholder:text-text-400 resize-none overflow-hidden py-0 leading-relaxed block font-normal antialiased"
                                rows={1}
                                autoFocus
                                style={{ minHeight: '1.5em' }}
                            />
                        </div>
                    </div>

                    {/* 2. Action Bar */}
                    <div className="flex gap-2 w-full items-center">
                        {/* Left Tools */}
                        <div className="relative flex-1 flex items-center shrink min-w-0 gap-1">
                            {/* Toggle Menu / Attach Button */}
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center justify-center relative shrink-0 transition-colors duration-200 h-8 w-8 rounded-lg active:scale-95 text-text-400 hover:text-text-200 hover:bg-bg-200"
                                type="button"
                                aria-label="Add files"
                            >
                                <Icons.Plus className="w-5 h-5" />
                            </button>

                            {toolbar}
                        </div>

                        {/* Right Tools */}
                        <div className="flex flex-row items-center min-w-0 gap-1">
                            {isStreaming && onStop ? (
                                <button
                                    onClick={onStop}
                                    className="inline-flex items-center justify-center shrink-0 transition-colors h-8 w-8 rounded-xl active:scale-95 bg-bg-300 text-text-100 hover:bg-[#4a4a47]"
                                    type="button"
                                    aria-label="Stop generating"
                                >
                                    <Square className="w-3.5 h-3.5 fill-current" />
                                </button>
                            ) : (
                                <button
                                    onClick={handleSend}
                                    disabled={!canSend}
                                    className={`
                                        inline-flex items-center justify-center relative shrink-0 transition-colors h-8 w-8 rounded-xl active:scale-95
                                        ${canSend
                                            ? 'bg-accent text-bg-0 hover:bg-accent-hover shadow-md'
                                            : 'bg-accent/30 text-bg-0/60 cursor-default'}
                                    `}
                                    type="button"
                                    aria-label="Send message"
                                >
                                    <Icons.ArrowUp className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Drag Overlay */}
            {
                isDragging && (
                    <div className="absolute inset-0 bg-bg-200/90 border-2 border-dashed border-accent rounded-2xl z-50 flex flex-col items-center justify-center backdrop-blur-sm pointer-events-none">
                        <Icons.Archive className="w-10 h-10 text-accent mb-2 animate-bounce" />
                        <p className="text-accent font-medium">Drop files to upload</p>
                    </div>
                )
            }

            {/* Hidden Input */}
            <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="text/*,.md,.csv,.json,.jsonl,.yaml,.yml,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.rb,.go,.rs,.java,.kt,.c,.h,.cpp,.hpp,.cs,.php,.sh,.sql,.toml,.ini,.log"
                className="hidden"
                onChange={(e) => {
                    if (e.target.files) handleFiles(e.target.files);
                    e.target.value = '';
                }}
            />

            {fileError && <p role="alert" className="mt-2 text-center text-xs text-[#f87171]">{fileError}</p>}
            <div className="text-center mt-3">
                <p className="text-xs text-text-500">
                    AI can make mistakes. Please check important information.
                </p>
            </div>
        </div >
    );
};

export default ClaudeChatInput;
