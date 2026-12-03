import React, { useMemo, useState } from 'react';
import { Archive, Check, Copy, Download, FileText } from 'lucide-react';
import { buildGnuC17MainCode, GNU_C17_HEADER_CODE } from '../engine/gnuC17Source';
import { GeneratorConfig } from '../engine/types';

interface GnuC17EngineSectionProps {
  config: GeneratorConfig;
}

export const GnuC17EngineSection: React.FC<GnuC17EngineSectionProps> = ({ config }) => {
  const [activeFile, setActiveFile] = useState<'header' | 'main'>('header');
  const [copied, setCopied] = useState(false);

  const mainCode = useMemo(() => buildGnuC17MainCode(config), [config]);
  const code = activeFile === 'header' ? GNU_C17_HEADER_CODE : mainCode;
  const filename = activeFile === 'header' ? 'harmony_engine.h' : 'main.c';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored in restricted frames
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="gnuc17-engine" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDD7CD] pb-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#18181B]">
            GNU C17 算法编曲与织体生成引擎源码
          </h2>
          <p className="text-sm text-[#52525B] mt-1">
            采用 ISO C17 + GNU 扩展（-std=gnu17）实现：含 _Static_assert、_Generic、__auto_type 语句表达式、case A ... B 范围分支与 __attribute__((cleanup)) 自动内存释放，main.c 参数实时同步上方试听面板。
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-1 bg-[#EFECE5] rounded-lg border border-[#DDD7CD]">
            <button
              type="button"
              onClick={() => setActiveFile('header')}
              data-testid="gnuc17-tab-header"
              className={`px-3 py-1.5 text-xs font-mono-tabular rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeFile === 'header'
                  ? 'bg-white text-[#18181B] font-semibold shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              harmony_engine.h
            </button>
            <button
              type="button"
              onClick={() => setActiveFile('main')}
              data-testid="gnuc17-tab-main"
              className={`px-3 py-1.5 text-xs font-mono-tabular rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeFile === 'main'
                  ? 'bg-white text-[#18181B] font-semibold shadow-xs'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              main.c
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#DDD7CD] bg-white rounded-lg hover:border-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制代码'}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#18181B] bg-[#18181B] text-[#F7F5F0] rounded-lg hover:bg-[#27272A] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            下载 {filename}
          </button>
        </div>
      </div>

      {/* Packaged Project & AFE C17 Comp Delivery Downloads */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[#DDD7CD] bg-[#EFECE5]/70">
        <div className="text-xs text-[#52525B]">
          <span className="font-semibold text-[#18181B]">工程与 AFE Comp 3.0 交付压缩包：</span>
          含 85 条 C17 只读谱与渲染引擎（-std=c17 -Werror）、全量 TS/React 工程源码及单文件 MD 规格书。
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/downloads/afe_comp_c17_delivery.zip"
            download="afe_comp_c17_delivery.zip"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#B45309] bg-[#B45309] text-white rounded-lg hover:bg-[#92400E] transition-colors whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5" />
            AFE C17 源码包 (.zip)
          </a>
          <a
            href="/downloads/auraflow_project_src.zip"
            download="auraflow_project_src.zip"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#18181B] bg-[#18181B] text-[#F7F5F0] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5" />
            完整工程源码 (.zip)
          </a>
          <a
            href="/downloads/AURAFLOW_GEMINI_COMP_COMPLETE.md"
            download="AURAFLOW_GEMINI_COMP_COMPLETE.md"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#DDD7CD] bg-white text-[#18181B] rounded-lg hover:border-[#18181B] transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            完整交付文档 (.md)
          </a>
        </div>
      </div>

      <div className="rounded-xl border border-[#27272A] bg-[#18181B] text-[#E4E4E7] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#27272A]/60 border-b border-[#27272A] text-xs font-mono-tabular text-[#A1A1AA]">
          <span>{filename} · GNU C17 (C17 + GNU Extensions)</span>
          <span>gcc -std=gnu17 -O2 -Wall -Wextra main.c -lm -o harmony_gen</span>
        </div>
        <pre className="p-4 text-xs leading-relaxed font-mono-tabular overflow-x-auto max-h-[420px]">
          <code>{code}</code>
        </pre>
      </div>
    </section>
  );
};
