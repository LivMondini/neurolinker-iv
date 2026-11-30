"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Check, X, PartyPopper, Gamepad2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { trueFalseQuestions } from "@/lib/neurolinker-data";

type Props = {
  perguntas?: {
    id: string;
    question: string;
    correctAnswer: boolean;
    category?: string;
  }[];
  onFinish?: (acertos: number, total: number) => void;
};

// Tempo que o feedback fica na tela antes de avançar (ms)
const FEEDBACK_DELAY = 2000;

export function MemoryGame({ perguntas, onFinish }: Props) {
  const questions = perguntas ?? trueFalseQuestions;
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const current = questions[index];

  function handleAnswer(answer: boolean) {
    if (feedback || !current) return;
    const correct = answer === current.correctAnswer;
    const novoScore = score + (correct ? 1 : 0);
    setFeedback(correct ? "correct" : "wrong");
    if (correct) setScore(novoScore);

    timer.current = setTimeout(() => {
      if (index + 1 < questions.length) {
        setIndex((i) => i + 1);
        setFeedback(null);
      } else {
        setFinished(true);
        onFinish?.(novoScore, questions.length);
      }
    }, FEEDBACK_DELAY);
  }

  function handleRestart() {
    setIndex(0);
    setFeedback(null);
    setFinished(false);
    setScore(0);
  }

  return (
    <Card className="flex flex-col gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-8">
      <div className="flex items-center gap-3">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
          <Gamepad2 className="size-6" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Jogo da Memória</h2>
      </div>

      {questions.length === 0 ? (
        <p className="text-lg text-slate-700">
          Ainda não há perguntas cadastradas. Peça ao seu cuidador para
          adicionar algumas.
        </p>
      ) : !finished ? (
        <div className="flex flex-col items-center gap-6 text-center">
          <p className="text-base font-semibold uppercase tracking-wide text-emerald-800">
            Pergunta {index + 1} de {questions.length}
          </p>
          <p
            id="pergunta-atual"
            className="text-xl font-medium leading-relaxed text-slate-900 sm:text-2xl"
          >
            {current.question}
          </p>

          {feedback ? (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                "flex items-center gap-2 rounded-full px-6 py-3 text-xl font-semibold",
                feedback === "correct"
                  ? "bg-emerald-100 text-emerald-900"
                  : "bg-rose-100 text-rose-900",
              )}
            >
              {feedback === "correct" ? (
                <Check className="size-6" aria-hidden="true" />
              ) : (
                <X className="size-6" aria-hidden="true" />
              )}
              {feedback === "correct"
                ? "Muito bem!"
                : "Não foi essa, mas tudo bem!"}
            </div>
          ) : (
            <div
              role="group"
              aria-labelledby="pergunta-atual"
              className="flex w-full flex-col gap-4 sm:flex-row"
            >
              <Button
                size="lg"
                onClick={() => handleAnswer(true)}
                className="h-16 flex-1 rounded-xl border-2 border-emerald-800 bg-emerald-700 text-xl font-bold text-white hover:bg-emerald-800 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Check
                  className="size-7"
                  aria-hidden="true"
                  data-icon="inline-start"
                />
                Verdadeiro
              </Button>
              <Button
                size="lg"
                onClick={() => handleAnswer(false)}
                variant="outline"
                className="h-16 flex-1 rounded-xl border-2 border-rose-800 bg-rose-50 text-xl font-bold text-rose-900 hover:bg-rose-100 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <X
                  className="size-7"
                  aria-hidden="true"
                  data-icon="inline-start"
                />
                Falso
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-4 py-4 text-center"
        >
          <div className="flex size-16 items-center justify-center rounded-full bg-blue-100 text-blue-900">
            <PartyPopper className="size-8" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            Você terminou o jogo!
          </p>
          <p className="text-xl text-slate-800">
            Você acertou {score} de {questions.length} perguntas.
          </p>
          <Button
            size="lg"
            onClick={handleRestart}
            className="h-14 rounded-2xl bg-emerald-700 px-8 text-lg font-semibold hover:bg-emerald-800 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Jogar novamente
          </Button>
        </div>
      )}
    </Card>
  );
}
