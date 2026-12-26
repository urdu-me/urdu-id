import Link from "next/link";
import {
  ArrowRight,
  Clock3,
  FileSpreadsheet,
  Fingerprint,
  KeyRound,
  MapPinned,
  ScanFace,
  ShieldCheck,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Logo, UrdumeLogo } from "@/components/logo";
import { getServerSession } from "@/lib/session";

const features: { n: string; icon: LucideIcon; title: string; text: string }[] = [
  {
    n: "01",
    icon: ScanFace,
    title: "Mapa facial vetorial, não foto",
    text: "O navegador mede 68 pontos do rosto e calcula uma assinatura de 128 números. O servidor recebe só esse mapa e cobra duas provas: geometria e aparência.",
  },
  {
    n: "02",
    icon: MapPinned,
    title: "Cerca virtual por GPS",
    text: "Cadastre os locais da empresa com endereço e raio. A cada marcação o servidor calcula a distância e registra se o celular estava dentro ou fora da área.",
  },
  {
    n: "03",
    icon: Clock3,
    title: "Hora oficial do servidor",
    text: "O horário nunca vem do relógio do celular. Se o aparelho estiver com a hora alterada, o registro oficial continua certo e ainda gera um alerta.",
  },
  {
    n: "04",
    icon: ShieldCheck,
    title: "Registros à prova de alteração",
    text: "Cada marcação é encadeada por hash à anterior do funcionário. Qualquer mudança em um registro quebra a corrente e fica evidente na auditoria.",
  },
  {
    n: "05",
    icon: FileSpreadsheet,
    title: "Relatórios prontos para a folha",
    text: "Espelho de ponto por pessoa, resumo do mês, exportação em CSV e fila de alertas para o gestor revisar antes de fechar o período.",
  },
  {
    n: "06",
    icon: Users,
    title: "Multiempresa desde o início",
    text: "Cada empresa tem seus próprios dados, locais e equipe. O dono e os gestores controlam papéis, e o funcionário entra com um código de convite.",
  },
];

const steps = [
  {
    title: "Crie a empresa e cadastre os locais",
    text: "Em poucos minutos você tem o ambiente pronto, com fuso horário, localização e política de cerca virtual.",
  },
  {
    title: "Convide o time com um código",
    text: "Cada funcionário cria a conta, entra com o código de 8 caracteres e cadastra o mapa do rosto uma única vez, com consentimento explícito.",
  },
  {
    title: "É só olhar para a câmera e registrar",
    text: "Entrada, intervalo e saída com um toque: rosto confirmado, localização conferida e horário do servidor.",
  },
];

const trustItems = [
  "Funciona direto no navegador do celular, sem baixar app",
  "A imagem da câmera não é enviada nem armazenada",
  "Mapa facial: 68 pontos de geometria + 128 números de aparência",
  "Aceite só quando as duas provas conferem com o cadastro",
  "Consentimento biométrico registrado (LGPD, art. 11)",
  "O funcionário pode apagar os próprios dados faciais",
  "Gestor revisa alertas de localização e relógio antes de fechar o ponto",
];

const INK = "#141612";
const PAPER = "#efece4";
const ACID = "#a3b86c";
const SIGNAL = "#d96b43";

function PhoneMockup() {
  return (
    <div className="relative mx-auto w-[286px] sm:w-[308px]">
      {/* bloco de cor deslocado: fio de terracota saltando da trama */}
      <div
        className="absolute -right-3 -bottom-4 h-full w-full rounded-[2.1rem] sm:-right-5 sm:-bottom-5"
        style={{ backgroundColor: SIGNAL }}
        aria-hidden
      />

      <div className="relative rounded-[2.1rem] border-2 border-white/15 bg-[#1c1f19] p-2 shadow-[6px_6px_0_rgba(0,0,0,0.35)]">
        <div className="overflow-hidden rounded-[1.65rem] bg-[#f7f4ee]">
          {/* barra de status */}
          <div className="flex items-center justify-between bg-[#141612] px-4 py-2 font-mono text-[10px] font-semibold tracking-wide text-[#efece4]/75">
            <span>08:02</span>
            <span className="h-3.5 w-16 rounded-full bg-black/70" />
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-1.5 rounded-full bg-[#a3b86c]" /> 4G
            </span>
          </div>

          <div className="px-4 pt-4 pb-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="eyebrow text-brand-700">Quinta · 12 fev</p>
                <p className="mt-1 font-display text-[19px] leading-none font-extrabold text-slate-950">Bom dia, Ana</p>
              </div>
              <span className="inline-flex items-center gap-1 border border-slate-300 bg-white px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.1em] text-slate-600 uppercase">
                <MapPinned className="size-3 text-brand-600" /> Matriz
              </span>
            </div>

            {/* tipos de marcação */}
            <div className="mt-3.5 grid grid-cols-4 gap-1" aria-hidden>
              {["Entrada", "Intervalo", "Retorno", "Saída"].map((label, i) => (
                <span
                  key={label}
                  className={`flex h-7 items-center justify-center rounded-md border text-[9px] font-semibold ${
                    i === 0
                      ? "border-slate-900 bg-slate-900 text-[#a3b86c]"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  {label}
                </span>
              ))}
            </div>

            {/* câmera */}
            <div className="relative mt-2.5 aspect-[4/4.15] overflow-hidden rounded-xl border-2 border-slate-900 bg-slate-900">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,#2b3027_0%,#141612_58%,#0a0b08_100%)]" />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between px-2.5 py-2">
                <span className="inline-flex items-center gap-1.5 bg-black/45 px-2 py-1 font-mono text-[9px] font-semibold tracking-[0.14em] text-white uppercase">
                  <span className="size-1.5 rounded-full bg-red-500" /> Ao vivo
                </span>
                <span className="font-mono text-[9px] font-semibold tracking-[0.14em] text-white/70 uppercase">
                  Etapa 2/3
                </span>
              </div>

              {/* rosto geométrico: silhueta + malha de pontos */}
              <div className="absolute inset-x-[21%] top-[15%] bottom-[18%]">
                <svg viewBox="0 0 120 150" className="h-full w-full" aria-hidden>
                  <ellipse
                    cx="60"
                    cy="76"
                    rx="43"
                    ry="56"
                    fill="none"
                    stroke="#a3b86c"
                    strokeWidth="1.6"
                    strokeDasharray="3 3"
                    opacity="0.8"
                  />
                  <g fill="#f7f4ee">
                    <circle cx="40" cy="64" r="2.3" />
                    <circle cx="49" cy="61" r="2.3" />
                    <circle cx="31" cy="61" r="2.3" />
                    <circle cx="80" cy="64" r="2.3" />
                    <circle cx="71" cy="61" r="2.3" />
                    <circle cx="89" cy="61" r="2.3" />
                    <circle cx="60" cy="78" r="2.3" />
                    <circle cx="54" cy="92" r="2.3" />
                    <circle cx="66" cy="92" r="2.3" />
                    <circle cx="47" cy="109" r="2.3" />
                    <circle cx="60" cy="112" r="2.3" />
                    <circle cx="73" cy="109" r="2.3" />
                    <circle cx="28" cy="91" r="2" />
                    <circle cx="92" cy="91" r="2" />
                    <circle cx="34" cy="114" r="2" />
                    <circle cx="86" cy="114" r="2" />
                    <circle cx="60" cy="134" r="2" />
                    <circle cx="44" cy="128" r="2" />
                    <circle cx="76" cy="128" r="2" />
                  </g>
                  <g stroke="#d96b43" strokeWidth="1" opacity="0.95">
                    <line x1="31" y1="61" x2="49" y2="61" />
                    <line x1="71" y1="61" x2="89" y2="61" />
                    <line x1="40" y1="64" x2="60" y2="78" />
                    <line x1="80" y1="64" x2="60" y2="78" />
                    <line x1="60" y1="78" x2="54" y2="92" />
                    <line x1="60" y1="78" x2="66" y2="92" />
                    <line x1="54" y1="92" x2="47" y2="109" />
                    <line x1="66" y1="92" x2="73" y2="109" />
                    <line x1="47" y1="109" x2="60" y2="112" />
                    <line x1="60" y1="112" x2="73" y2="109" />
                    <line x1="28" y1="91" x2="34" y2="114" />
                    <line x1="92" y1="91" x2="86" y2="114" />
                    <line x1="34" y1="114" x2="44" y2="128" />
                    <line x1="86" y1="114" x2="76" y2="128" />
                    <line x1="44" y1="128" x2="60" y2="134" />
                    <line x1="76" y1="128" x2="60" y2="134" />
                  </g>
                </svg>
              </div>

              <div className="absolute inset-x-0 bottom-0 bg-[#141612]/92 px-3 py-2.5">
                <p className="flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-[#efece4]">
                  <ScanFace className="size-3.5 text-[#a3b86c]" /> Pisque uma vez, devagar
                </p>
              </div>
            </div>

            {/* comprovante */}
            <div className="mt-2.5 border border-slate-300 border-l-[3px] border-l-[#d96b43] bg-white px-3 py-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#a3b86c] text-slate-950">
                  <ShieldCheck className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12px] leading-tight font-semibold text-slate-900">Entrada registrada</p>
                  <p className="font-mono text-[10px] text-slate-500">08:02:14 · duas provas ok</p>
                </div>
              </div>
            </div>

            <dl className="mt-2 border-y border-slate-300 text-[10px]">
              <div className="flex items-center justify-between border-b border-slate-200 py-1.5">
                <dt className="flex items-center gap-1.5 font-mono tracking-wide text-slate-500 uppercase">
                  <MapPinned className="size-3 text-[#7a9442]" /> Cerca
                </dt>
                <dd className="font-semibold text-slate-900">Dentro da área · 24 m</dd>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <dt className="flex items-center gap-1.5 font-mono tracking-wide text-slate-500 uppercase">
                  <Clock3 className="size-3 text-[#7a9442]" /> Relógio
                </dt>
                <dd className="font-mono font-semibold text-slate-900">Servidor · 08:02:14</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* etiquetas impressas */}
      <div className="absolute top-20 -left-10 hidden -rotate-2 border-2 border-[#141612] bg-[#f7f4ee] px-3 py-2 shadow-[3px_3px_0_#141612] sm:block">
        <p className="font-mono text-[9px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
          O que o servidor recebe
        </p>
        <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-900">68 pts + 128 vetores</p>
      </div>
      <div
        className="absolute -right-11 bottom-14 hidden rotate-2 px-3 py-2 shadow-[3px_3px_0_#141612] sm:block"
        style={{ backgroundColor: ACID, color: INK }}
      >
        <p className="font-mono text-[9px] font-semibold tracking-[0.14em] uppercase opacity-70">Fotos guardadas</p>
        <p className="mt-0.5 font-display text-lg leading-none font-extrabold">zero</p>
      </div>
    </div>
  );
}

export default async function LandingPage() {
  const session = await getServerSession();
  const primaryHref = session ? "/ponto" : "/cadastro";
  const primaryLabel = session ? "Ir para o ponto" : "Começar agora";

  return (
    <div className="min-h-dvh text-slate-900" style={{ backgroundColor: PAPER }}>
      {/* ============================ HEADER ============================ */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#141612]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo dark />
          <nav className="hidden items-center gap-8 font-mono text-[11px] font-bold tracking-[0.14em] text-[#efece4]/65 uppercase md:flex">
            <a href="#recursos" className="transition hover:text-[#a3b86c]">
              Recursos
            </a>
            <a href="#como-funciona" className="transition hover:text-[#a3b86c]">
              Como funciona
            </a>
            <a href="#privacidade" className="transition hover:text-[#a3b86c]">
              Privacidade
            </a>
          </nav>
          <div className="flex items-center gap-1.5">
            {session ? (
              <Link
                href="/ponto"
                className="inline-flex h-10 items-center gap-2 rounded-md border-2 border-[#a3b86c] bg-[#a3b86c] px-4 font-mono text-[11px] font-bold tracking-[0.08em] text-[#141612] uppercase transition hover:bg-[#bdcc8b]"
              >
                Abrir o Urdu ID <ArrowRight className="size-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/entrar"
                  className="inline-flex h-10 items-center rounded-md px-3.5 text-sm font-semibold text-[#efece4]/80 transition hover:text-[#a3b86c]"
                >
                  Entrar
                </Link>
                <Link
                  href="/cadastro"
                  className="inline-flex h-10 items-center rounded-md border-2 border-[#a3b86c] bg-[#a3b86c] px-4 text-sm font-bold text-[#141612] shadow-[3px_3px_0_rgba(217,107,67,0.85)] transition hover:bg-[#bdcc8b]"
                >
                  Criar conta
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ============================ HERO ============================ */}
      <section className="bg-grid relative overflow-hidden bg-[#141612] text-[#efece4]">
        {/* fio de urdidura decorrendo pela lateral */}
        <div
          className="pointer-events-none absolute inset-y-0 left-[7%] hidden w-px bg-gradient-to-b from-transparent via-[#a3b86c]/35 to-transparent lg:block"
          aria-hidden
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.06fr_0.94fr] lg:gap-10 lg:pt-20 lg:pb-24">
          <div className="animate-rise">
            <p className="flex items-center gap-3 font-mono text-[11px] font-bold tracking-[0.16em] text-[#a3b86c] uppercase">
              <span className="h-px w-8 bg-[#a3b86c]" aria-hidden />
              Ponto eletrônico para PMEs
            </p>

            <h1 className="mt-6 font-display text-[2.5rem] leading-[1.03] font-extrabold tracking-[-0.03em] text-[#efece4] sm:text-5xl lg:text-[3.45rem]">
              Bata o ponto com o rosto.{" "}
              <span className="text-[#a3b86c]">Sem guardar a sua foto.</span>
            </h1>

            <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-[#efece4]/70">
              O Urdu ID confere quem é por um{" "}
              <strong className="font-semibold text-[#efece4]">mapa vetorial do rosto</strong> — 68 pontos de
              geometria e uma assinatura de 128 números —, valida a cerca virtual por GPS e registra tudo com o
              horário do servidor. A imagem da câmera nunca sai do celular.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={primaryHref}
                className="inline-flex h-13 items-center justify-center gap-2 rounded-md border-2 border-[#141612] bg-[#a3b86c] px-7 font-mono text-[12.5px] font-bold tracking-[0.1em] text-[#141612] uppercase shadow-[4px_4px_0_#d96b43] transition hover:bg-[#bdcc8b] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
              >
                {primaryLabel} <ArrowRight className="size-5" />
              </Link>
              <Link
                href={session ? "/historico" : "/entrar"}
                className="inline-flex h-13 items-center justify-center gap-2 rounded-md border-2 border-[#efece4]/35 px-7 text-base font-semibold text-[#efece4] transition hover:border-[#a3b86c] hover:text-[#a3b86c]"
              >
                {session ? "Ver meu histórico" : "Já tenho conta"}
              </Link>
            </div>

            <ul className="mt-9 grid max-w-lg gap-x-6 gap-y-2.5 border-t border-white/15 pt-5 text-sm text-[#efece4]/75 sm:grid-cols-2">
              {[
                "Roda no navegador do celular",
                "Instale na tela inicial (PWA)",
                "Duas provas faciais por marcação",
                "Multiempresa desde o 1º dia",
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#a3b86c]">+</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-rise-slow pb-4 lg:pl-6">
            <PhoneMockup />
          </div>
        </div>
      </section>

      {/* ============================ FAIXA DE VERIFICAÇÃO ============================ */}
      <section className="border-y-2 border-[#141612] bg-[#a3b86c] text-[#141612]">
        <div className="mx-auto grid max-w-6xl divide-y divide-[#141612]/20 px-4 sm:px-6 md:grid-cols-3 md:divide-x md:divide-y-0">
          {[
            { n: "A", icon: ScanFace, title: "Quem é", text: "Mapa facial com prova de vivacidade (piscar)." },
            { n: "B", icon: MapPinned, title: "Onde está", text: "Cerca virtual por GPS avaliada no servidor." },
            { n: "C", icon: Clock3, title: "Quando foi", text: "Horário do servidor, imune ao relógio do celular." },
          ].map(({ n, icon: Icon, title, text }) => (
            <div key={title} className="flex items-start gap-4 py-6 md:px-7 md:first:pl-0 md:last:pr-0">
              <span className="font-mono text-[11px] font-bold text-[#141612]/60">{n}</span>
              <Icon className="mt-0.5 size-5 shrink-0 text-[#141612]" />
              <div>
                <p className="font-display text-lg leading-none font-extrabold text-[#141612]">{title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#141612]/75">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ============================ RECURSOS ============================ */}
      <section id="recursos" className="scroll-mt-20 border-b border-slate-300">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
            <div>
              <p className="eyebrow text-brand-700">Recursos</p>
              <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[1.04] font-extrabold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
                Tudo o que um ponto eletrônico confiável precisa
              </h2>
            </div>
            <p className="max-w-md text-base leading-relaxed text-slate-600 lg:justify-self-end">
              Simples para quem bate o ponto, completo para quem gere a equipe e seguro para os dados de todo mundo.
              Sem app para instalar e sem foto arquivada.
            </p>
          </div>

          <div className="mt-12 grid border-t border-l border-slate-300 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ n, icon: Icon, title, text }) => (
              <article
                key={title}
                className="group border-r border-b border-slate-300 bg-[#f7f4ee] p-6 transition-colors hover:bg-white sm:p-7"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-brand-700">{n}</span>
                  <Icon className="size-5 text-slate-400 transition-colors group-hover:text-brand-700" />
                </div>
                <h3 className="mt-7 font-display text-[22px] leading-[1.12] font-bold text-slate-950">{title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ============================ COMO FUNCIONA ============================ */}
      <section id="como-funciona" className="scroll-mt-20 border-b border-slate-300 bg-[#e4dfd3]">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <p className="eyebrow text-brand-700">Como funciona</p>
              <h2 className="mt-3 font-display text-4xl leading-[1.04] font-extrabold tracking-[-0.025em] text-slate-950 sm:text-[2.75rem]">
                Do cadastro ao primeiro registro em minutos
              </h2>
              <p className="mt-5 text-base leading-relaxed text-slate-600">
                Nada de instalação, treinamento longo ou equipamento caro. O celular que o funcionário já tem vira o
                relógio de ponto da empresa.
              </p>

              <div className="mt-8 border-l-[3px] border-[#d96b43] bg-white px-5 py-4 shadow-[3px_3px_0_rgba(20,22,18,0.1)]">
                <p className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700">
                  <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-700" />
                  <span>
                    <strong className="font-semibold text-slate-950">Privacidade por padrão:</strong> a imagem da
                    câmera nunca é enviada. O navegador transforma o rosto em um mapa de 68 pontos (136 coordenadas)
                    mais uma assinatura de 128 números. Só esses vetores chegam ao servidor.
                  </span>
                </p>
              </div>
            </div>

            <ol>
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="grid grid-cols-[5.25rem_1fr] gap-4 border-t border-slate-900/15 py-7 first:pt-2 last:border-b"
                >
                  <div>
                    <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                      Etapa
                    </span>
                    <p className="mt-1 font-display text-[2.5rem] leading-none font-extrabold tracking-[-0.03em] text-brand-600">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                  </div>
                  <div className="pt-1">
                    <h3 className="font-display text-[23px] leading-tight font-bold text-slate-950">{step.title}</h3>
                    <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-slate-600">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ============================ PRIVACIDADE / SEGURANÇA ============================ */}
      <section
        id="privacidade"
        className="bg-grid relative scroll-mt-20 overflow-hidden border-b-2 border-[#141612] bg-[#141612] py-20 text-[#efece4]"
      >
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div>
            <p className="eyebrow text-[#a3b86c]">Privacidade e conformidade</p>
            <h2 className="mt-3 max-w-xl font-display text-4xl leading-[1.04] font-extrabold tracking-[-0.025em] text-[#efece4] sm:text-[2.75rem]">
              Biometria tratada com o cuidado que a LGPD exige
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#efece4]/70">
              Dado biométrico é dado sensível. Por isso o sistema foi desenhado para coletar o mínimo necessário,
              guardar vetores em vez de imagens e dar controle ao titular.
            </p>

            <ul className="mt-8 grid gap-x-8 sm:grid-cols-2">
              {trustItems.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 border-t border-white/15 py-3.5 text-sm leading-relaxed text-[#efece4]/85"
                >
                  <span className="mt-0.5 font-mono text-xs font-bold text-[#a3b86c]">+</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="border border-white/15 bg-[#0d0f0a]/60 p-6 sm:p-8">
            <div className="flex items-center gap-3 border-b border-white/15 pb-5">
              <span className="flex size-11 shrink-0 items-center justify-center border border-[#a3b86c]/40 bg-[#a3b86c]/10 text-[#a3b86c]">
                <Fingerprint className="size-5.5" />
              </span>
              <div>
                <p className="font-display text-xl font-bold text-[#efece4]">Como o rosto é conferido</p>
                <p className="mt-0.5 text-sm text-[#efece4]/60">No aparelho, em poucos segundos, sem sair da tela</p>
              </div>
            </div>

            <ol className="mt-2">
              {[
                {
                  title: "Detecção e enquadramento",
                  text: "O navegador encontra o rosto na câmera, confere se há um só rosto e se ele está bem posicionado na moldura.",
                },
                {
                  title: "Prova de vivacidade",
                  text: "É preciso piscar quando solicitado, com a sequência olho aberto → fechado → aberto. Uma foto parada não passa por essa etapa.",
                },
                {
                  title: "Dois mapas, duas provas",
                  text: "O modelo extrai 68 pontos do rosto, normalizados por posição, escala e inclinação da cabeça (136 números), e uma assinatura de aparência de 128 números.",
                },
                {
                  title: "Conferência no servidor",
                  text: "O servidor compara os dois vetores com o cadastro. O ponto só é aceito se a geometria e a aparência ficarem dentro do limite — e registra a distância obtida.",
                },
              ].map((step, i) => (
                <li
                  key={step.title}
                  className="grid grid-cols-[2.25rem_1fr] gap-3 border-b border-white/10 py-4 last:border-b-0"
                >
                  <span className="font-mono text-[11px] font-bold text-[#a3b86c]">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="text-sm font-semibold text-[#efece4]">{step.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-[#efece4]/65">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="mt-3 flex items-start gap-2.5 border-l-2 border-amber-400/70 bg-amber-400/10 px-3.5 py-3 text-xs leading-relaxed text-amber-100/85">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <span>
                Importante: a prova de vivacidade por piscar é uma primeira camada, adequada para validação. Para
                operação em escala com exigência antifraude mais forte, o próximo passo é a vivacidade dedicada no
                servidor.
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* ============================ CTA FINAL ============================ */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid gap-8 rounded-lg border-2 border-[#141612] bg-[#a3b86c] px-7 py-10 text-[#141612] shadow-[8px_8px_0_#141612] sm:px-12 sm:py-14 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <p className="font-mono text-[11px] font-bold tracking-[0.16em] text-[#141612]/70 uppercase">
              Valide com a sua equipe
            </p>
            <h2 className="mt-3 max-w-2xl font-display text-4xl leading-[1.02] font-extrabold tracking-[-0.025em] text-[#141612] sm:text-[2.9rem]">
              Comece a validar o ponto eletrônico da sua empresa hoje
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#141612]/75">
              Crie a empresa, cadastre os locais, compartilhe o código com o time. Leva menos tempo do que instalar um
              relógio de parede.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 lg:items-stretch">
            <Link
              href={session ? "/ponto" : "/cadastro"}
              className="inline-flex h-13 items-center justify-center gap-2 rounded-md border-2 border-[#141612] bg-[#141612] px-7 text-base font-semibold text-[#a3b86c] transition hover:bg-[#1c1f19]"
            >
              {session ? "Abrir o ponto" : "Criar minha conta"} <ArrowRight className="size-5" />
            </Link>
            <a
              href="mailto:ola@urdume.dev"
              className="inline-flex h-13 items-center justify-center gap-2 rounded-md border-2 border-[#141612] px-7 text-base font-semibold text-[#141612] transition hover:bg-[#141612]/10"
            >
              <KeyRound className="size-4.5" /> Falar com a Urdume
            </a>
          </div>
        </div>
      </section>

      {/* ============================ FOOTER ============================ */}
      <footer className="border-t border-white/10 bg-[#141612] text-[#efece4]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-sm">
              <Logo dark showTagline />
              <p className="mt-4 text-xs leading-relaxed text-[#efece4]/60">
                Ponto eletrônico com mapa facial vetorial, geolocalização e hora do servidor.
                <br className="hidden sm:block" /> Projeto em validação — não substitui, por si só, a homologação
                exigida pela legislação trabalhista.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:items-end sm:text-right">
              <div className="flex flex-col gap-2.5 sm:items-end">
                <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#efece4]/50 uppercase">
                  Um produto do ateliê
                </p>
                <a
                  href="https://urdume.vercel.app"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Urdume — Ateliê de Software (abre o site do ateliê)"
                  className="inline-flex rounded-sm text-[#efece4] transition-colors hover:text-[#a3b86c] focus-visible:text-[#a3b86c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3b86c]"
                >
                  <UrdumeLogo />
                </a>
              </div>
              <p className="font-mono text-[10px] leading-relaxed tracking-[0.08em] text-[#efece4]/55 uppercase">
                Feito à mão. Preço de gente.
                <br />© 2026 Urdume — Ateliê de Software
              </p>
              <a
                href="mailto:ola@urdume.dev"
                className="font-mono text-[11px] font-bold text-[#a3b86c] transition hover:text-[#bdcc8b]"
              >
                ola@urdume.dev
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
