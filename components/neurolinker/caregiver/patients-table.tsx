"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { PatientProfile } from "./patient-profile";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  UserRound,
  Plus,
  Search,
  KeyRound,
  ExternalLink,
  Loader2,
  RefreshCw,
  Link2,
  Smartphone,
  Trash2,
  MoreHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { EngagementLevel, PatientSummary } from "@/lib/neurolinker-data";
import {
  addPaciente,
  deletePaciente,
  redefinirPin,
  gerarCodigoPareamento,
  listarDispositivos,
  revogarDispositivo,
  rowToPatient,
  type DispositivoRow,
  type ResumoAtividade,
} from "@/lib/supabase";

const engagementClassName: Record<EngagementLevel, string> = {
  Alto: "border-emerald-200 bg-emerald-100/60 text-emerald-800 hover:bg-emerald-100/60",
  Médio:
    "border-amber-200 bg-amber-100/60 text-amber-800 hover:bg-amber-100/60",
  Baixo: "border-rose-200 bg-rose-100/60 text-rose-800 hover:bg-rose-100/60",
};

// "Agora mesmo", "Há 5 min", "Hoje às 14:30", "Ontem às 09:10", "12 de out às 14:30"
function formatarUltimaAtividade(valor: string | null | undefined): string {
  if (!valor) return "Ainda sem atividade";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor; // já veio em texto (ex.: "Ainda sem atividade")

  const agora = new Date();
  const diffMin = Math.floor((agora.getTime() - data.getTime()) / 60000);
  if (diffMin < 1) return "Agora mesmo";
  if (diffMin < 60) return `Há ${diffMin} min`;

  const hora = data.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const inicioHoje = new Date(
    agora.getFullYear(),
    agora.getMonth(),
    agora.getDate(),
  );
  const inicioOntem = new Date(inicioHoje);
  inicioOntem.setDate(inicioOntem.getDate() - 1);

  if (data >= inicioHoje) return `Hoje às ${hora}`;
  if (data >= inicioOntem) return `Ontem às ${hora}`;

  const dia = data
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
    .replace(".", "");
  const ano =
    data.getFullYear() !== agora.getFullYear()
      ? ` de ${data.getFullYear()}`
      : "";
  return `${dia}${ano} às ${hora}`;
}

function formatarData(valor: string): string {
  return new Date(valor).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
interface Props {
  atividade?: Record<string, ResumoAtividade>;
  patients: PatientSummary[];
  activePatientId?: string;
  onSelectPatient: (id: string) => void;
  onAddPatient: (patient: PatientSummary) => void;
  onAccessPatient: (id: string) => void;
  // Opcional: quem usa a tabela remove o paciente da lista quando isto é chamado.
  onDeletePatient?: (id: string) => void;
}

export function PatientsTable({
  atividade,
  patients,
  activePatientId,
  onSelectPatient,
  onAddPatient,
  onAccessPatient,
  onDeletePatient,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [stage, setStage] = useState("Inicial");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  // PIN recém-gerado: mostrado uma única vez, nunca mais legível (no banco só existe o hash).
  const [created, setCreated] = useState<{
    name: string;
    pin: string;
    novo: boolean;
  } | null>(null);
  // PIN guardado (não mostrado) até o aparelho ser pareado
  const [pendingPin, setPendingPin] = useState<{
    id: string;
    name: string;
    pin: string;
  } | null>(null);
  // Redefinição de PIN
  const [resetTarget, setResetTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");
  // Código de pareamento (primeiro acesso no aparelho do paciente)
  const [pairTarget, setPairTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [pairCode, setPairCode] = useState<{
    codigo: string;
    expiraEm: string;
  } | null>(null);
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState("");
  // Aparelhos vinculados (listar e revogar)
  const [devTarget, setDevTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [devices, setDevices] = useState<DispositivoRow[]>([]);
  const [devLoading, setDevLoading] = useState(false);
  const [devError, setDevError] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  // Exclusão de paciente
  const [delTarget, setDelTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [delError, setDelError] = useState("");

  // Perfil do idoso (janela com ficha + Linha da Vida + memórias)
  const [profileId, setProfileId] = useState<string | null>(null);
  // Guarda localmente os pacientes editados, para a tabela atualizar na hora
  const [edited, setEdited] = useState<Record<string, PatientSummary>>({});
  const shown = patients.map((p) => edited[p.id] ?? p);
  const profilePatient = shown.find((p) => p.id === profileId) ?? null;

  async function handleDelete() {
    if (!delTarget) return;
    setDeleting(true);
    setDelError("");
    try {
      await deletePaciente(delTarget.id);
      onDeletePatient?.(delTarget.id);
      setDelTarget(null);
    } catch (err: any) {
      console.error("Erro ao excluir paciente:", err?.message, err?.code);
      setDelError("Não foi possível excluir o paciente. Tente novamente.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleReset() {
    if (!resetTarget) return;
    setResetting(true);
    setResetError("");
    try {
      const pin = await redefinirPin(resetTarget.id);
      setCreated({ name: resetTarget.name, pin, novo: true });
      setResetTarget(null);
    } catch (err) {
      console.error(err);
      setResetError("Não foi possível gerar um novo PIN. Tente novamente.");
    } finally {
      setResetting(false);
    }
  }

  async function handlePair(id: string, patientName: string) {
    setPairTarget({ id, name: patientName });
    setPairCode(null);
    setPairError("");
    setPairing(true);
    try {
      setPairCode(await gerarCodigoPareamento(id));
    } catch (err: any) {
      console.error("Erro ao gerar código:", err?.message, err?.code);
      setPairError("Não foi possível gerar o código. Tente novamente.");
    } finally {
      setPairing(false);
    }
  }

  async function carregarDispositivos(pacienteId: string) {
    setDevLoading(true);
    setDevError("");
    try {
      setDevices(await listarDispositivos(pacienteId));
    } catch (err: any) {
      console.error("Erro ao listar aparelhos:", err?.message, err?.code);
      setDevError("Não foi possível carregar os aparelhos.");
    } finally {
      setDevLoading(false);
    }
  }

  function handleOpenDevices(id: string, patientName: string) {
    setDevTarget({ id, name: patientName });
    setDevices([]);
    setConfirmRevokeId(null);
    carregarDispositivos(id);
  }

  async function handleRevoke(dispositivoId: string) {
    if (!devTarget) return;
    setRevokingId(dispositivoId);
    setDevError("");
    try {
      await revogarDispositivo(dispositivoId);
      setConfirmRevokeId(null);
      await carregarDispositivos(devTarget.id);
    } catch (err: any) {
      console.error("Erro ao revogar aparelho:", err?.message, err?.code);
      setDevError("Não foi possível revogar o aparelho. Tente novamente.");
    } finally {
      setRevokingId(null);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !age) return;

    setSaving(true);
    setErrorMessage("");
    try {
      const { paciente, pin } = await addPaciente({
        name: name.trim(),
        age: Number(age),
        stage: `Estágio ${stage}`,
        avatarUrl: avatarUrl.trim() || undefined,
      });
      const patient = rowToPatient(paciente);
      onAddPatient(patient);
      onSelectPatient(patient.id);

      setOpen(false);
      setPendingPin({ id: patient.id, name: patient.name, pin });
      handlePair(patient.id, patient.name);
      setName("");
      setAge("");
      setStage("Inicial");
      setAvatarUrl("");
    } catch (err) {
      console.error(err);
      setErrorMessage(
        "Não foi possível cadastrar o paciente. Tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  const filteredPatients = shown.filter((patient) => {
    const query = search.trim().toLowerCase();
    return (
      !query ||
      patient.name.toLowerCase().includes(query) ||
      patient.stage.toLowerCase().includes(query)
    );
  });

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Pacientes recentes</CardTitle>
          <CardDescription>
            Acompanhe e gerencie o status e o engajamento diário de cada
            paciente.
          </CardDescription>
        </div>
        <Button
          onClick={() => setOpen(true)}
          className="bg-[#0284c7] hover:bg-[#0284c7]/90"
        >
          <Plus data-icon="inline-start" />
          Cadastrar novo paciente
        </Button>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou estágio..."
            className="pl-9"
            aria-label="Buscar pacientes"
          />
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Paciente</TableHead>
                <TableHead>Estágio</TableHead>
                <TableHead>Última atividade</TableHead>
                <TableHead>Engajamento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
           <TableBody>
              {filteredPatients.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="py-8 text-center text-sm text-muted-foreground"
                  >
                    {patients.length === 0 ? (
                      "Você ainda não cadastrou nenhum paciente."
                    ) : (
                      <>Nenhum paciente encontrado para &quot;{search}&quot;.</>
                    )}
                  </TableCell>
                </TableRow>
              )}

              {filteredPatients.map((patient) => (
                <TableRow
                  key={patient.id}
                  className={
                    patient.id === activePatientId ? "bg-[#0284c7]/5" : ""
                  }
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="size-9">
                        <AvatarImage
                          src={patient.avatarUrl}
                          alt={patient.name}
                        />
                        <AvatarFallback>
                          {patient.name
                            .split(" ")
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-foreground">
                          {patient.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {patient.age} anos
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {patient.stage}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {atividade === undefined
                      ? "—"
                      : atividade[patient.id]?.ultima
                        ? formatarUltimaAtividade(atividade[patient.id].ultima)
                        : "Sem atividade recente"}
                  </TableCell>
                  <TableCell>
                    {atividade === undefined ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : !atividade[patient.id] ? (
                      <span className="text-xs text-muted-foreground">
                        Sem dados ainda
                      </span>
                    ) : (
                      <>
                        <div className="flex min-w-24 items-center gap-2">
                          <Progress
                            value={atividade[patient.id].score ?? 0}
                            className="h-2"
                          />
                          <span className="text-xs font-medium">
                            {atividade[patient.id].score}%
                          </span>
                        </div>
                        <Badge
                          className={`mt-1 text-[10px] ${engagementClassName[atividade[patient.id].nivel ?? "Baixo"]}`}
                        >
                          {atividade[patient.id].nivel}
                        </Badge>
                      </>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={
                        patient.status === "Ativo"
                          ? "border-emerald-200 bg-emerald-100/60 text-emerald-800 hover:bg-emerald-100/60"
                          : patient.status === "Em avaliação"
                            ? "border-amber-200 bg-amber-100/60 text-amber-800 hover:bg-amber-100/60"
                            : "border-rose-200 bg-rose-100/60 text-rose-800 hover:bg-rose-100/60"
                      }
                    >
                      {patient.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-nowrap items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onSelectPatient(patient.id);
                          setProfileId(patient.id);
                        }}
                      >
                        Gerenciar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResetError("");
                          setResetTarget({
                            id: patient.id,
                            name: patient.name,
                          });
                        }}
                      >
                        <RefreshCw data-icon="inline-start" />
                        Novo PIN
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleOpenDevices(patient.id, patient.name)
                        }
                      >
                        <Smartphone data-icon="inline-start" />
                        Aparelhos
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onAccessPatient(patient.id)}
                      >
                        <ExternalLink data-icon="inline-start" />
                        Acessar conta
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Mais ações para ${patient.name}`}
                            />
                          }
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            className="text-red-700 focus:bg-red-50 focus:text-red-700"
                            onClick={() => {
                              setDelError("");
                              setDelTarget({
                                id: patient.id,
                                name: patient.name,
                              });
                            }}
                          >
                            <Trash2 className="mr-2 size-4" />
                            Excluir paciente
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      {/* Perfil do idoso */}
      <Dialog
        open={profilePatient !== null}
        onOpenChange={(value) => !value && setProfileId(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Perfil do paciente</DialogTitle>
            <DialogDescription>
              Dados, Linha da Vida e memórias cadastradas.
            </DialogDescription>
          </DialogHeader>
          {profilePatient && (
            <PatientProfile
              key={profilePatient.id}
              patient={profilePatient}
              resumo={atividade?.[profilePatient.id]}
              onUpdated={(p) => setEdited((cur) => ({ ...cur, [p.id]: p }))}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Cadastro */}
      <Dialog open={open} onOpenChange={(value) => !saving && setOpen(value)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Cadastrar novo paciente</DialogTitle>
            <DialogDescription>
              Adicione os dados básicos para criar um novo Baú do Paciente.
              Depois de criar, você recebe um código para parear o aparelho do
              paciente e, em seguida, o PIN de acesso.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit}>
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="patient-name">Nome completo</FieldLabel>
                <Input
                  id="patient-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Rosa Pereira"
                  required
                />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="patient-age">Idade</FieldLabel>
                  <Input
                    id="patient-age"
                    type="number"
                    min="1"
                    max="120"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="78"
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="patient-stage">
                    Estágio da doença
                  </FieldLabel>
                  <select
                    id="patient-stage"
                    value={stage}
                    onChange={(e) => setStage(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option>Inicial</option>
                    <option>Moderado</option>
                    <option>Avançado</option>
                  </select>
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="patient-avatar">
                  Foto ou avatar (URL opcional)
                </FieldLabel>
                <Input
                  id="patient-avatar"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                />
              </Field>
            </FieldGroup>

            {errorMessage && (
              <p className="mt-4 text-sm font-medium text-red-600">
                {errorMessage}
              </p>
            )}

            <DialogFooter className="mt-6">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#0284c7] hover:bg-[#0284c7]/90"
              >
                {saving ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <UserRound data-icon="inline-start" />
                )}
                Criar paciente
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação para excluir paciente */}
      <Dialog
        open={delTarget !== null}
        onOpenChange={(value) => !deleting && !value && setDelTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir {delTarget?.name}?</DialogTitle>
            <DialogDescription>
              Isso apaga o paciente e tudo ligado a ele: memórias, fotos,
              perguntas do jogo e aparelhos pareados. Não dá para desfazer.
            </DialogDescription>
          </DialogHeader>
          {delError && (
            <p className="text-sm font-medium text-red-600">{delError}</p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={deleting}
              onClick={() => setDelTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              disabled={deleting}
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-600/90"
            >
              {deleting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Excluir de vez
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação para gerar novo PIN */}
      <Dialog
        open={resetTarget !== null}
        onOpenChange={(value) => !resetting && !value && setResetTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gerar novo PIN?</DialogTitle>
            <DialogDescription>
              O PIN atual de {resetTarget?.name} deixará de funcionar
              imediatamente. O novo PIN será mostrado uma única vez.
            </DialogDescription>
          </DialogHeader>
          {resetError && (
            <p className="text-sm font-medium text-red-600">{resetError}</p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={resetting}
              onClick={() => setResetTarget(null)}
            >
              Cancelar
            </Button>
            <Button
              disabled={resetting}
              onClick={handleReset}
              className="bg-[#0284c7] hover:bg-[#0284c7]/90"
            >
              {resetting && <Loader2 className="mr-2 size-4 animate-spin" />}
              Gerar novo PIN
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Aparelhos vinculados */}
      <Dialog
        open={devTarget !== null}
        onOpenChange={(value) => !revokingId && !value && setDevTarget(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Aparelhos de {devTarget?.name}</DialogTitle>
            <DialogDescription>
              Aparelhos que já foram pareados. Ao revogar um, ele deixa de
              acessar o baú e precisa ser pareado de novo.
            </DialogDescription>
          </DialogHeader>

          {devLoading && (
            <div className="flex justify-center py-6">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {!devLoading && devices.length === 0 && !devError && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Nenhum aparelho pareado ainda.
            </p>
          )}

          {devices.length > 0 && (
            <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
              {devices.map((d) => {
                const revogado = Boolean(d.revoked_at);
                return (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${revogado ? "bg-slate-50 opacity-70" : ""}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {d.nome || "Aparelho sem nome"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Pareado em {formatarData(d.created_at)} ·{" "}
                        {d.last_used_at
                          ? `Último uso: ${formatarUltimaAtividade(d.last_used_at)}`
                          : "ainda não usado"}
                      </p>
                    </div>

                    {revogado ? (
                      <Badge className="border-rose-200 bg-rose-100/60 text-rose-800 hover:bg-rose-100/60">
                        Revogado
                      </Badge>
                    ) : confirmRevokeId === d.id ? (
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={revokingId === d.id}
                          onClick={() => setConfirmRevokeId(null)}
                        >
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          disabled={revokingId === d.id}
                          onClick={() => handleRevoke(d.id)}
                          className="bg-red-600 text-white hover:bg-red-600/90"
                        >
                          {revokingId === d.id && (
                            <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                          )}
                          Confirmar
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirmRevokeId(d.id)}
                      >
                        Revogar
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {devError && (
            <p className="text-sm font-medium text-red-600">{devError}</p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              disabled={Boolean(revokingId)}
              onClick={() => setDevTarget(null)}
            >
              Fechar
            </Button>
            <Button
              onClick={() => {
                const alvo = devTarget;
                setDevTarget(null);
                if (alvo) handlePair(alvo.id, alvo.name);
              }}
              className="bg-[#0284c7] hover:bg-[#0284c7]/90"
            >
              <Link2 data-icon="inline-start" />
              Parear novo aparelho
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Código de pareamento */}
      <Dialog
        open={pairTarget !== null}
        onOpenChange={(value) =>
          !pairing && !value && !pendingPin && setPairTarget(null)
        }
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Parear aparelho de {pairTarget?.name}</DialogTitle>
            <DialogDescription>
              Digite este código na tela &quot;Primeiro acesso&quot; do aparelho
              do paciente. Ele vale por 10 minutos e só funciona uma vez. Depois
              disso, o paciente entra apenas com o PIN de 6 dígitos.
            </DialogDescription>
          </DialogHeader>

          {pairing && (
            <div className="flex justify-center py-6">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {pairCode && (
            <div className="rounded-xl bg-sky-50 py-6 text-center">
              <p className="font-mono text-4xl font-semibold tracking-[0.3em] text-sky-900">
                {pairCode.codigo}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Válido até{" "}
                {new Date(pairCode.expiraEm).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          )}

          {pairError && (
            <p className="text-sm font-medium text-red-600">{pairError}</p>
          )}

          <DialogFooter>
            {pendingPin ? (
              <>
                <Button
                  variant="outline"
                  disabled={pairing}
                  onClick={() => handlePair(pendingPin.id, pendingPin.name)}
                >
                  Gerar novo código
                </Button>
                <Button
                  disabled={pairing || !pairCode}
                  onClick={() => {
                    setCreated({
                      name: pendingPin.name,
                      pin: pendingPin.pin,
                      novo: false,
                    });
                    setPendingPin(null);
                    setPairTarget(null);
                  }}
                  className="bg-[#0284c7] hover:bg-[#0284c7]/90"
                >
                  Já digitei o código, mostrar PIN
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  disabled={pairing}
                  onClick={() => setPairTarget(null)}
                >
                  Fechar
                </Button>
                {pairError && (
                  <Button
                    onClick={() =>
                      pairTarget && handlePair(pairTarget.id, pairTarget.name)
                    }
                    className="bg-[#0284c7] hover:bg-[#0284c7]/90"
                  >
                    Tentar de novo
                  </Button>
                )}
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PIN gerado: aparece uma única vez */}
      <Dialog
        open={created !== null}
        onOpenChange={(value) => !value && setCreated(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {created?.novo ? "Novo PIN gerado" : "Paciente cadastrado"}
            </DialogTitle>
            <DialogDescription>
              Anote o PIN de {created?.name} agora. Por segurança, ele não
              poderá ser mostrado de novo.
              {created?.novo && " O PIN anterior deixou de funcionar."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-center gap-3 rounded-xl bg-amber-50 py-6">
            <KeyRound className="size-6 text-amber-700" />
            <span className="font-mono text-4xl font-semibold tracking-[0.3em] text-amber-900">
              {created?.pin}
            </span>
          </div>
          <DialogFooter>
            <Button
              onClick={() => setCreated(null)}
              className="bg-[#0284c7] hover:bg-[#0284c7]/90"
            >
              Anotei o PIN
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}