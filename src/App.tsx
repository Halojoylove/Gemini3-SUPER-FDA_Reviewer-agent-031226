import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { extractTextFromPDF } from './lib/pdf';
import { generateGuidance, GenerationResult, askQuestion } from './lib/gemini';
import { Mermaid } from './components/Mermaid';
import { cn } from './lib/utils';
import {
  Settings, Upload, FileText, Download, MessageSquare, AlertTriangle,
  BarChart3, Globe, Activity, CheckCircle2, XCircle, Send, Loader2, StopCircle, HelpCircle,
  Type as TypeIcon, FileUp, Network
} from 'lucide-react';

const i18n = {
  English: {
    title: "🏥 AI MedDev Review Guidance & Checklist System",
    sidebar_title: "⚙️ Settings",
    upload_label: "📄 Upload Published Guidance (PDF)",
    paste_label: "📝 Paste Guidance Text",
    generate_btn: "✨ Generate Guidance & Checklist",
    model_select: "🧠 Select LLM Model",
    painter_select: "🎨 Select Painter Style",
    prompt_edit: "📝 Edit System Prompt",
    edit_markdown: "✍️ Edit Generated Markdown",
    download_md: "⬇️ Download Markdown",
    download_txt: "⬇️ Download TXT",
    wow1: "🌟 WOW 1: Visual Flowchart (Mermaid)",
    wow2: "🌟 WOW 2: Global Standards Cross-Referencer",
    wow3: "🌟 WOW 3: Risk Predictor (Top 3 Failures)",
    wow4: "🌟 WOW 4: Document Q&A Chatbot",
    wow5: "🌟 WOW 5: Auto-Mermaid Flowchart Generator",
    wow6: "🌟 WOW 6: Summary Dashboard",
    chat_placeholder: "Ask a question about the document...",
    generating: "Extracting text and analyzing via AI...",
    stop_generating: "Stop Generation",
    upload_warning: "Please upload a PDF or paste text first!",
    used_prompt: "Prompt Used:",
    follow_up: "20 Follow-up Questions",
    status_extracting: "Extracting text from PDF...",
    status_analyzing: "AI is analyzing document...",
    status_generating: "Generating WOW features...",
    status_finalizing: "Finalizing results...",
  },
  "繁體中文": {
    title: "🏥 AI 醫療器材審查指引與清單生成系統",
    sidebar_title: "⚙️ 系統設定",
    upload_label: "📄 上傳已發布之指引文件 (PDF)",
    paste_label: "📝 貼上指引文字",
    generate_btn: "✨ 生成審查指引與清單",
    model_select: "🧠 選擇 LLM 模型",
    painter_select: "🎨 選擇畫家藝術風格",
    prompt_edit: "📝 編輯系統提示詞 (Prompt)",
    edit_markdown: "✍️ 編輯生成的 Markdown 結果",
    download_md: "⬇️ 下載 Markdown 檔案",
    download_txt: "⬇️ 下載 TXT 檔案",
    wow1: "🌟 WOW 1: 視覺化審查流程圖 (Mermaid)",
    wow2: "🌟 WOW 2: 國際法規智能對照",
    wow3: "🌟 WOW 3: 模擬退件風險評估 (Top 3 致命缺陷)",
    wow4: "🌟 WOW 4: AI 智能問答助手",
    wow5: "🌟 WOW 5: AI 自動化審查流程圖 (Auto-Mermaid Flowchart Generator)",
    wow6: "🌟 WOW 6: AI 自動化審查摘要儀表板",
    chat_placeholder: "詢問關於文件的問題...",
    generating: "正在萃取文字並進行 AI 分析...",
    stop_generating: "停止生成",
    upload_warning: "請先上傳 PDF 文件或貼上文字！",
    used_prompt: "使用的提示詞：",
    follow_up: "20 個後續追問建議",
    status_extracting: "正在從 PDF 萃取文字...",
    status_analyzing: "AI 正在分析文件結構...",
    status_generating: "正在生成 WOW 創新功能...",
    status_finalizing: "正在完成最終結果...",
  }
};

const painters = [
  "Normal (無風格)", "Leonardo da Vinci (達文西)", "Vincent van Gogh (梵谷)", "Pablo Picasso (畢卡索)",
  "Claude Monet (莫內)", "Salvador Dali (達利)", "Rembrandt (林布蘭)", "Michelangelo (米開朗基羅)",
  "Frida Kahlo (卡蘿)", "Andy Warhol (安迪沃荷)", "Georgia O'Keeffe (歐姬芙)", "Gustav Klimt (克林姆)",
  "Edvard Munch (孟克)", "Pierre-Auguste Renoir (雷諾瓦)", "Paul Cezanne (塞尚)",
  "Jackson Pollock (波拉克)", "Henri Matisse (馬諦斯)", "Edgar Degas (竇加)",
  "Edward Hopper (霍普)", "Johannes Vermeer (維梅爾)", "Wassily Kandinsky (康丁斯基)"
];

const DEFAULT_PROMPT = `你是一個專業的 FDA/TFDA 醫療器材審查員。請根據使用者上傳的法規指引內容，萃取重點並生成一份包含「第一部分：臨床前審查指引」與「第二部分：查驗登記審查清單 (表格形式)」的 Markdown 文件。
輸出語言：繁體中文。
結構請參考以下範例：
產品規格要求 (包含適應症、工程圖、材質證明等)
生物相容性評估 (包含豁免機制、ISO 10993等)
滅菌確效 (包含無菌標準、ISO驗證等)
機械性質評估 (包含剛性、疲勞、破壞等)
特定風險與額外評估 (包含MRI相容性等)
最後附上具有[審查項目、審查重點、審查結果、備註] 四個欄位的 Markdown 審查清單表格。`;

export default function App() {
  const [lang, setLang] = useState<'繁體中文' | 'English'>('繁體中文');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [model, setModel] = useState('gemini-3.1-pro-preview');
  const [painter, setPainter] = useState(painters[0]);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [file, setFile] = useState<File | null>(null);
  const [pdfText, setPdfText] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState(0);
  const [generationStatus, setGenerationStatus] = useState('');
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [editedMarkdown, setEditedMarkdown] = useState('');
  const [usedPrompt, setUsedPrompt] = useState('');
  const abortControllerRef = useRef<AbortController | null>(null);

  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model', parts: { text: string }[] }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  const t = i18n[lang];

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const handleGenerate = async () => {
    if (inputMode === 'upload' && !file) {
      alert(t.upload_warning);
      return;
    }
    if (inputMode === 'paste' && !pastedText.trim()) {
      alert(t.upload_warning);
      return;
    }

    setIsGenerating(true);
    setGenerationStep(1);
    setGenerationStatus(t.status_extracting);
    
    abortControllerRef.current = new AbortController();
    
    try {
      let text = '';
      if (inputMode === 'upload' && file) {
        if (!pdfText) {
          text = await extractTextFromPDF(file);
          setPdfText(text);
        } else {
          text = pdfText;
        }
      } else {
        text = pastedText;
        setPdfText(pastedText); // Save for chat context
      }
      
      setGenerationStep(2);
      setGenerationStatus(t.status_analyzing);
      
      // Simulate a small delay for visual feedback of the step
      await new Promise(resolve => setTimeout(resolve, 800));
      
      setGenerationStep(3);
      setGenerationStatus(t.status_generating);
      
      const res = await generateGuidance(text, model, painter, prompt, lang, abortControllerRef.current.signal);
      
      setGenerationStep(4);
      setGenerationStatus(t.status_finalizing);
      
      setResult(res);
      setEditedMarkdown(res.markdown);
      setUsedPrompt(prompt);
    } catch (error: any) {
      if (error.message === 'AbortError') {
        console.log('Generation aborted by user');
      } else {
        console.error(error);
        alert('Generation failed. Check console for details.');
      }
    } finally {
      setIsGenerating(false);
      setGenerationStep(0);
      setGenerationStatus('');
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleChat = async () => {
    if (!chatInput.trim() || !pdfText) return;
    
    const newHistory: { role: 'user' | 'model', parts: { text: string }[] }[] = [...chatHistory, { role: 'user', parts: [{ text: chatInput }] }];
    setChatHistory(newHistory);
    setChatInput('');
    setIsChatting(true);

    try {
      const responseText = await askQuestion(pdfText, chatInput, newHistory);
      setChatHistory([...newHistory, { role: 'model', parts: [{ text: responseText }] }]);
    } catch (error) {
      console.error(error);
      setChatHistory([...newHistory, { role: 'model', parts: [{ text: 'Error generating response.' }] }]);
    } finally {
      setIsChatting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-50 transition-colors duration-300 flex">
      {/* Sidebar */}
      <aside className="w-80 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 p-6 flex flex-col h-screen sticky top-0 overflow-y-auto shrink-0">
        <div className="flex items-center gap-2 mb-8">
          <Settings className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-xl font-semibold">{t.sidebar_title}</h2>
        </div>

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium mb-2">Language / 語言</label>
            <div className="flex gap-2 bg-slate-100 dark:bg-slate-700 p-1 rounded-lg">
              {(['繁體中文', 'English'] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLang(l)}
                  className={cn(
                    "flex-1 py-1.5 text-sm rounded-md transition-all",
                    lang === l ? "bg-white dark:bg-slate-600 shadow-sm font-medium" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Theme / 主題</label>
            <div className="flex gap-2 bg-slate-100 dark:bg-slate-700 p-1 rounded-lg">
              {(['light', 'dark'] as const).map((th) => (
                <button
                  key={th}
                  onClick={() => setTheme(th)}
                  className={cn(
                    "flex-1 py-1.5 text-sm rounded-md transition-all capitalize",
                    theme === th ? "bg-white dark:bg-slate-600 shadow-sm font-medium" : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  )}
                >
                  {th}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">{t.model_select}</label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            >
              <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview</option>
              <option value="gemini-3-pro-preview">gemini-3-pro-preview</option>
              <option value="gemini-3.1-flash-preview">gemini-3.1-flash-preview</option>
              <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">{t.painter_select}</label>
            <select
              value={painter}
              onChange={(e) => setPainter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            >
              {painters.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">{t.prompt_edit}</label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={6}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none resize-none"
            />
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 overflow-y-auto h-screen">
        <div className="max-w-5xl mx-auto space-y-8">
          
          <header className="border-b border-slate-200 dark:border-slate-700 pb-6">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
              <Activity className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
              {t.title}
            </h1>
          </header>

          {/* Input Section */}
          <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
            <div className="flex gap-4 border-b border-slate-200 dark:border-slate-700 mb-6">
              <button
                onClick={() => setInputMode('upload')}
                className={cn(
                  "pb-3 font-medium text-sm transition-colors flex items-center gap-2 relative",
                  inputMode === 'upload' ? "text-indigo-600 dark:text-indigo-400" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                )}
              >
                <FileUp className="w-4 h-4" />
                {t.upload_label.split(' ')[1]} PDF
                {inputMode === 'upload' && (
                  <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />
                )}
              </button>
              <button
                onClick={() => setInputMode('paste')}
                className={cn(
                  "pb-3 font-medium text-sm transition-colors flex items-center gap-2 relative",
                  inputMode === 'paste' ? "text-indigo-600 dark:text-indigo-400" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                )}
              >
                <TypeIcon className="w-4 h-4" />
                {t.paste_label.split(' ')[1]} Text
                {inputMode === 'paste' && (
                  <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />
                )}
              </button>
            </div>

            {inputMode === 'upload' ? (
              <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-10 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors">
                <Upload className="w-10 h-10 text-slate-400 mb-4" />
                <label className="cursor-pointer text-center">
                  <span className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300">
                    {t.upload_label}
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        setFile(e.target.files[0]);
                        setPdfText('');
                      }
                    }}
                  />
                </label>
                {file && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{file.name}</p>}
              </div>
            ) : (
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={lang === 'English' ? "Paste your guidance text here..." : "在此貼上您的指引文字..."}
                className="w-full h-40 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
              />
            )}

            {/* WOW Status Indicators */}
            <AnimatePresence>
              {isGenerating && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-6 overflow-hidden"
                >
                  <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-xl p-4 border border-indigo-100 dark:border-indigo-800/30">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
                        {generationStatus}
                      </span>
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-900/50 px-2 py-1 rounded-full">
                        {Math.round((generationStep / 4) * 100)}%
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4].map((step) => (
                        <div key={step} className="h-1.5 flex-1 bg-indigo-100 dark:bg-indigo-900/40 rounded-full overflow-hidden">
                          <motion.div
                            className="h-full bg-indigo-500 dark:bg-indigo-400"
                            initial={{ width: '0%' }}
                            animate={{ width: generationStep >= step ? '100%' : '0%' }}
                            transition={{ duration: 0.5 }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-6 flex justify-end gap-3">
              {isGenerating && (
                <button
                  onClick={handleStop}
                  className="flex items-center gap-2 bg-red-100 hover:bg-red-200 text-red-700 dark:bg-red-900/30 dark:hover:bg-red-900/50 dark:text-red-400 px-6 py-2.5 rounded-lg font-medium transition-colors"
                >
                  <StopCircle className="w-5 h-5" />
                  {t.stop_generating}
                </button>
              )}
              <button
                onClick={handleGenerate}
                disabled={isGenerating || (inputMode === 'upload' ? !file : !pastedText.trim())}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileText className="w-5 h-5" />}
                {isGenerating ? t.generating : t.generate_btn}
              </button>
            </div>
          </section>

          {/* Results Section */}
          <AnimatePresence>
            {result && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-8"
              >
                {/* WOW 6: Summary Dashboard */}
                <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center">
                    <BarChart3 className="w-8 h-8 text-blue-500 mb-3" />
                    <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">Estimated Review Days</h3>
                    <p className="text-3xl font-bold mt-1">{result.dashboard.estimated_days}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center">
                    <Activity className="w-8 h-8 text-amber-500 mb-3" />
                    <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">Complexity</h3>
                    <p className="text-3xl font-bold mt-1">{result.dashboard.complexity}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-3" />
                    <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">Key Areas</h3>
                    <div className="flex flex-wrap justify-center gap-2 mt-2">
                      {result.dashboard.key_areas.map((area, i) => (
                        <span key={i} className="text-xs bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded-md">
                          {area}
                        </span>
                      ))}
                    </div>
                  </div>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-8">
                    {/* Used Prompt Display */}
                    <section className="bg-slate-100 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
                      <h4 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-2">{t.used_prompt}</h4>
                      <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{usedPrompt}</p>
                    </section>

                    {/* WOW 1: Mermaid */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <Activity className="w-5 h-5 text-indigo-500" />
                        {t.wow1}
                      </h3>
                      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4">
                        <Mermaid chart={result.mermaid} />
                      </div>
                    </section>

                    {/* Markdown Editor */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                          <FileText className="w-5 h-5 text-indigo-500" />
                          {t.edit_markdown}
                        </h3>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleDownload(editedMarkdown, 'Guidance.md', 'text/markdown')}
                            className="text-sm flex items-center gap-1 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 px-3 py-1.5 rounded-md transition-colors"
                          >
                            <Download className="w-4 h-4" /> MD
                          </button>
                          <button
                            onClick={() => handleDownload(editedMarkdown, 'Guidance.txt', 'text/plain')}
                            className="text-sm flex items-center gap-1 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 px-3 py-1.5 rounded-md transition-colors"
                          >
                            <Download className="w-4 h-4" /> TXT
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-[500px]">
                        <textarea
                          value={editedMarkdown}
                          onChange={(e) => setEditedMarkdown(e.target.value)}
                          className="w-full h-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-sm font-mono focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                        />
                        <div className="w-full h-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 overflow-y-auto prose prose-sm dark:prose-invert max-w-none">
                          <Markdown>{editedMarkdown}</Markdown>
                        </div>
                      </div>
                    </section>

                    {/* WOW 5: System Component Mermaid */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <Network className="w-5 h-5 text-indigo-500" />
                        {t.wow5}
                      </h3>
                      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4">
                        <Mermaid chart={result.system_mermaid} />
                      </div>
                    </section>
                  </div>

                  <div className="space-y-8">
                    {/* WOW 2: Cross Ref */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                        <Globe className="w-5 h-5 text-blue-500" />
                        {t.wow2}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {result.cross_reference}
                      </p>
                    </section>

                    {/* WOW 3: Risks */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700 border-l-4 border-l-red-500">
                      <h3 className="text-lg font-semibold mb-3 flex items-center gap-2 text-red-600 dark:text-red-400">
                        <AlertTriangle className="w-5 h-5" />
                        {t.wow3}
                      </h3>
                      <ul className="space-y-3">
                        {result.risks.map((risk, i) => (
                          <li key={i} className="text-sm flex gap-2 text-slate-700 dark:text-slate-300">
                            <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                            <span>{risk}</span>
                          </li>
                        ))}
                      </ul>
                    </section>

                    {/* WOW 4: Chatbot */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col h-[500px]">
                      <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-indigo-500" />
                        <h3 className="font-semibold">{t.wow4}</h3>
                      </div>
                      <div className="flex-1 overflow-y-auto p-4 space-y-4">
                        {chatHistory.length === 0 ? (
                          <p className="text-sm text-center text-slate-500 dark:text-slate-400 mt-10">
                            Ask questions about the uploaded document.
                          </p>
                        ) : (
                          chatHistory.map((msg, i) => (
                            <div key={i} className={cn("flex", msg.role === 'user' ? "justify-end" : "justify-start")}>
                              <div className={cn(
                                "max-w-[85%] rounded-2xl px-4 py-2 text-sm",
                                msg.role === 'user' 
                                  ? "bg-indigo-600 text-white rounded-br-none" 
                                  : "bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-none"
                              )}>
                                <div className="prose prose-sm dark:prose-invert max-w-none">
                                  <Markdown>{msg.parts[0].text}</Markdown>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                        {isChatting && (
                          <div className="flex justify-start">
                            <div className="bg-slate-100 dark:bg-slate-700 rounded-2xl rounded-bl-none px-4 py-2 text-sm flex gap-1">
                              <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" />
                              <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-75" />
                              <span className="w-2 h-2 bg-slate-400 rounded-full animate-bounce delay-150" />
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="p-4 border-t border-slate-200 dark:border-slate-700">
                        <form
                          onSubmit={(e) => { e.preventDefault(); handleChat(); }}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder={t.chat_placeholder}
                            className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full px-4 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!chatInput.trim() || isChatting}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-full transition-colors disabled:opacity-50"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        </form>
                      </div>
                    </section>
                    {/* Follow-up Questions */}
                    <section className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <HelpCircle className="w-5 h-5 text-indigo-500" />
                        {t.follow_up}
                      </h3>
                      <ul className="space-y-2 list-decimal list-inside text-sm text-slate-700 dark:text-slate-300">
                        <li>您希望系統支援哪些特定的醫療器材分類（如：Class I, II, III）的專屬範本？</li>
                        <li>是否需要將生成的審查清單直接匯出為 Word (.docx) 或 Excel (.xlsx) 格式？</li>
                        <li>您希望 AI 智能問答助手 (WOW 4) 能夠記住跨文件的歷史對話嗎？</li>
                        <li>合規信心熱力圖 (WOW 5) 的評分標準是否需要根據特定法規（如 ISO 13485）進行權重調整？</li>
                        <li>是否需要加入「協作功能」，讓多位審查員可以同時在同一份清單上進行註解與編輯？</li>
                        <li>您希望系統能夠自動比對「舊版」與「新版」法規指引的差異，並高亮顯示修改處嗎？</li>
                        <li>是否需要整合 Firebase 或 Supabase 來儲存審查員的歷史生成紀錄與文件？</li>
                        <li>摘要儀表板 (WOW 6) 中的「預估審查天數」是否需要根據貴機構的歷史數據進行機器學習校準？</li>
                        <li>您希望系統支援上傳多個 PDF 文件，並進行跨文件的綜合分析嗎？</li>
                        <li>是否需要加入「自動翻譯」功能，將生成的中文清單一鍵轉換為英文或其他語言？</li>
                        <li>畫家藝術風格 (Painter Style) 功能是否需要擴充至包含特定的「文學家」或「電影導演」風格？</li>
                        <li>您希望系統在發現高風險退件項目 (WOW 3) 時，自動生成一段給廠商的「補件建議信」嗎？</li>
                        <li>是否需要加入語音輸入功能，讓審查員可以用說的方式向 AI 助手提問？</li>
                        <li>系統是否需要支援 OCR（光學字元辨識），以處理掃描版或圖片格式的 PDF 文件？</li>
                        <li>您希望在 Markdown 編輯器中加入即時預覽 (Live Preview) 的雙視窗同步捲動功能嗎？</li>
                        <li>是否需要將 Mermaid 流程圖 (WOW 1) 支援匯出為 PNG 或 SVG 圖片檔？</li>
                        <li>您希望系統能夠自動從 PDF 中擷取表格數據，並轉換為可編輯的 Excel 格式嗎？</li>
                        <li>是否需要加入「權限管理」機制，區分一般審查員與主管的檢視與操作權限？</li>
                        <li>您希望系統在生成清單後，自動發送 Email 通知給相關的專案負責人嗎？</li>
                        <li>關於深淺色主題 (Theme)，您是否希望系統能根據使用者的作業系統設定自動切換？</li>
                      </ul>
                    </section>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
