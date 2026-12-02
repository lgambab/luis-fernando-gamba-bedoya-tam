import React, { useState } from "react";
import { BookOpen, Cpu, Home, MessageSquareCode } from "lucide-react";
import { HomeView, type MainSection } from "./components/HomeView";
import { ScratchpadView } from "./components/ScratchpadView";
import { MnistView } from "./components/MnistView";
import { CircuitAiView } from "./components/CircuitAiView";

const NAV_ITEMS: Array<{
  id: MainSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "Inicio", label: "Inicio", icon: Home },
  { id: "Scratchpad", label: "Scratchpad", icon: BookOpen },
  { id: "MNIST", label: "MNIST (0 al 99)", icon: Cpu },
  { id: "CircuitAI", label: "CircuitAI", icon: MessageSquareCode },
];

export default function App() {
  const [section, setSection] = useState<MainSection>("Inicio");

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white sticky top-0 z-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/favicon.svg"
              alt="TAM Lab"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-50 p-1"
            />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                TAM Lab · Laboratorio Integrado
              </h1>
              <p className="text-xs text-slate-500">
                Teoría del Aprendizaje de Máquina · UNAL Manizales
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        {section === "Inicio" && <HomeView onNavigate={setSection} />}
        {section === "Scratchpad" && <ScratchpadView />}
        {section === "MNIST" && <MnistView />}
        {section === "CircuitAI" && <CircuitAiView />}
      </main>
    </div>
  );
}
