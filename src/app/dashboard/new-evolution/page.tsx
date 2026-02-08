'use client';

import { useState, useEffect, useRef } from "react";
import { Mic, Square, FileText, Loader2, RefreshCw, Sparkles, ChevronLeft, ChevronRight, X, Wand2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { generatePDF } from "@/app/actions/generate";
import { getMyProfile } from "@/app/actions/profile";
import { toast } from "sonner";
import Lottie from "lottie-react";
import recordingMicAnim from "@/assets/recording-mic.json";
import Link from "next/link";
// import { uploadPDFToDrive } from "@/app/actions/drive"; // Removido: integração com Google Drive desabilitada
// import jsPDF from "jspdf"; // Removido: PDF agora é gerado no servidor

type AppState = "initial" | "recording" | "processing" | "review";

// Tipos para Speech Recognition
interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
}

declare global {
  interface Window {
    SpeechRecognition: SpeechRecognitionConstructor;
    webkitSpeechRecognition: SpeechRecognitionConstructor;
  }
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
}

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message: string;
}

// Mapeamento de profissões para conselhos (ordem alfabética)
const PROFESSION_COUNCIL_MAP: Record<string, string> = {
  "Cirurgião-Dentista": "CRO",
  "Enfermeiro": "COREN",
  "Fisioterapeuta": "CREFITO",
  "Fonoaudiólogo": "CREFONO",
  "Médico": "CRM",
  "Nutricionista": "CRN",
  "Profissional de Educação Física": "CREF",
  "Psicólogo": "CRP",
  "Terapeuta Ocupacional": "CREFITO",
  "Veterinário": "CRMV",
};

const PROFESSIONS = Object.keys(PROFESSION_COUNCIL_MAP);

export default function NewEvolutionPage() {
  const [isUploading, setIsUploading] = useState(false);

  const [state, setState] = useState<AppState>("initial");
  const [step, setStep] = useState<'recording' | 'form'>('recording');
  const [transcription, setTranscription] = useState("");
  const [examsText, setExamsText] = useState("");
  const [rawTranscription, setRawTranscription] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExamsOnlyMode, setIsExamsOnlyMode] = useState(false); // Para mensagem de processamento
  const [recognition, setRecognition] = useState<SpeechRecognition | null>(null);
  const finalTranscriptRef = useRef("");
  
  const [patientData, setPatientData] = useState({
    nome: "",
    idade: "",
    queixa: "",
    diagnostico: "",
    conduta: "",
    dataAtendimento: new Date().toLocaleDateString('pt-BR')
  });

  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);

  // Dados profissionais
  const [professionalData, setProfessionalData] = useState({
    nome: "",
    profissao: "",
    conselho: "",
    numeroConselho: "",
    officeAddress: "",
    phone: "",
    email: "",
  });

  const [councilNumberLabel, setCouncilNumberLabel] = useState("Ex: 123456-F");
  const [logo, setLogo] = useState<string | null>(null);
  const [examFiles, setExamFiles] = useState<File[]>([]);
  
  // Estados para o fluxo inverso (página de edição)
  const [isAddingAudio, setIsAddingAudio] = useState(false);
  const [additionalAudioRecorder, setAdditionalAudioRecorder] = useState<MediaRecorder | null>(null);
  const [additionalRecognition, setAdditionalRecognition] = useState<SpeechRecognition | null>(null);
  const [additionalRawTranscription, setAdditionalRawTranscription] = useState("");
  const additionalFinalTranscriptRef = useRef("");
  const [isProcessingAdditional, setIsProcessingAdditional] = useState(false);
  const [isRevisingWithAI, setIsRevisingWithAI] = useState(false);
  const [additionalExamFiles, setAdditionalExamFiles] = useState<File[]>([]);

  // Função para fazer upload da logo
  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setLogo(result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Função para fazer upload de múltiplos exames
  const handleExamUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const currentCount = examFiles.length;
    const newFilesCount = files.length;
    const totalCount = currentCount + newFilesCount;

    // Verificar limite de 3 arquivos
    if (totalCount > 3) {
      toast.error("Limite de 3 arquivos excedido", {
        description: `Você já tem ${currentCount} arquivo(s). Pode adicionar no máximo ${3 - currentCount} arquivo(s) mais.`,
      });
      // Limpar o input
      event.target.value = '';
      return;
    }

    // Armazenar arquivos File diretamente (sem conversão para base64 no frontend)
    const filesArray = Array.from(files);
    setExamFiles(prev => [...prev, ...filesArray]);

    // Limpar o input para permitir reupload do mesmo arquivo
    event.target.value = '';
  };

  // Função para remover um arquivo de exame específico
  const handleRemoveExam = (index: number) => {
    setExamFiles(prev => prev.filter((_, i) => i !== index));
  };

  // Atualizar conselho automaticamente quando a profissão mudar
  const handleProfessionChange = (profissao: string) => {
    setProfessionalData({
      ...professionalData,
      profissao,
      conselho: PROFESSION_COUNCIL_MAP[profissao] || "",
    });
  };

  // Atualizar label do número do conselho baseado na profissão
  useEffect(() => {
    switch (professionalData.profissao) {
      case "Cirurgião-Dentista":
        setCouncilNumberLabel("CRO (ex: 12345/SP)");
        break;
      case "Profissional de Educação Física":
        setCouncilNumberLabel("CREF (ex: 123456-G/SP)");
        break;
      case "Veterinário":
        setCouncilNumberLabel("CRMV (ex: 12345/SP)");
        break;
      default:
        setCouncilNumberLabel("Ex: 123456-F");
    }
  }, [professionalData.profissao]);

  // Carregar dados do perfil do usuário automaticamente ao montar
  useEffect(() => {
    const loadUserProfile = async () => {
      try {
        const result = await getMyProfile();
        
        if (result.success && result.profile) {
          const profile = result.profile;
          setProfessionalData({
            nome: profile.name || "",
            profissao: profile.profession || "",
            conselho: profile.councilType || "",
            numeroConselho: profile.councilNumber || "",
            officeAddress: profile.officeAddress || "",
            phone: profile.phone || "",
            email: profile.email || "",
          });
          
          // Carregar logo se existir (converter URL para base64)
          if (profile.clinicLogoUrl) {
            try {
              const response = await fetch(profile.clinicLogoUrl);
              if (response.ok) {
                const blob = await response.blob();
                const reader = new FileReader();
                reader.onloadend = () => {
                  setLogo(reader.result as string);
                };
                reader.readAsDataURL(blob);
              } else {
                console.warn("Não foi possível carregar a logo do perfil");
              }
            } catch (error) {
              console.error("Erro ao carregar logo:", error);
            }
          }
        }
      } catch (error) {
        console.error("Erro ao carregar perfil:", error);
      }
    };
    
    loadUserProfile();
  }, []);

  // Inicializar Speech Recognition para transcrição em tempo real
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

      if (SpeechRecognition) {
        const recognitionInstance = new SpeechRecognition() as SpeechRecognition;
        recognitionInstance.continuous = true;
        recognitionInstance.interimResults = true;
        recognitionInstance.lang = "pt-BR";

        recognitionInstance.onresult = (event: SpeechRecognitionEvent) => {
          let interimTranscript = "";
          let finalTranscript = finalTranscriptRef.current;

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += transcript + " ";
            } else {
              interimTranscript += transcript;
            }
          }

          finalTranscriptRef.current = finalTranscript;
          setRawTranscription(finalTranscript + interimTranscript);
        };

        recognitionInstance.onerror = (event: SpeechRecognitionErrorEvent) => {
          console.error("Erro no reconhecimento de voz:", event.error);
        };

        recognitionInstance.onend = () => {
          // Não reiniciar automaticamente
        };

        setRecognition(recognitionInstance);
      }
    }
  }, []);

  const startRecording = async () => {
    try {
      // Limpar transcrições anteriores
      setRawTranscription("");
      finalTranscriptRef.current = "";
      
      // Iniciar MediaRecorder para capturar áudio
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const audioBlob = new Blob(chunks, { type: "audio/wav" });
        processAudio(audioBlob);
      };

      recorder.start();
      setMediaRecorder(recorder);
      
      // Iniciar Speech Recognition para transcrição em tempo real
      if (recognition) {
        try {
          recognition.start();
        } catch (e) {
          console.log("Speech Recognition já estava ativo");
        }
      }
      
      setState("recording");
    } catch (err) {
      alert("Erro ao acessar microfone. Verifique as permissões.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorder) {
      mediaRecorder.stop();
    }
    
    if (recognition) {
      recognition.stop();
    }
    
    setIsProcessing(true);
    setState("processing");
  };

  const processAudio = async (audioBlob: Blob) => {
    setIsExamsOnlyMode(false); // Marcar que estamos processando áudio
    try {
      // Criar FormData para enviar áudio e arquivos de exame
      const formData = new FormData();
      formData.append('audio', audioBlob, 'audio.wav');
      
      // Adicionar arquivos de exame ao FormData
      examFiles.forEach((file) => {
        formData.append('examFiles', file);
      });
      
      // Enviar via API route usando FormData (sem header Content-Type - navegador define boundary automaticamente)
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar evolução');
      }
      
      const data = await response.json();

      // Verificar se houve erro
      if ('error' in data) {
        alert(`Erro: ${data.error}`);
        setIsProcessing(false);
        setState("initial");
        return;
      }

      // Preencher automaticamente os campos estruturados
      setPatientData(prev => ({
        ...prev,
        nome: data.nome || prev.nome,
        idade: data.idade || prev.idade,
        queixa: data.queixa || prev.queixa,
        diagnostico: data.diagnostico || prev.diagnostico,
        conduta: data.conduta || prev.conduta
      }));
      
      // Preencher transcrição técnica (evolução)
      setTranscription(data.technicalTranscription || data.transcricao_corrigida || "");
      
      // Preencher análise de exames (separado)
      setExamsText(data.examsAnalysis || "");
      
      setIsProcessing(false);
      setState("review");
      setStep('form'); // Sincronizar estado visual: mudar para tela de formulário
    } catch (error) {
      console.error(error);
      alert("Erro ao processar áudio. Tente novamente.");
      setIsProcessing(false);
      setState("initial");
    }
  };
  
  // Função para processar apenas com exames (sem áudio)
  const processExamsOnly = async () => {
    if (examFiles.length === 0) {
      toast.error("Nenhum arquivo anexado", {
        description: "Anexe pelo menos um exame ou laudo para continuar.",
      });
      return;
    }
    
    setIsProcessing(true);
    setIsExamsOnlyMode(true); // Marcar que estamos no modo apenas exames
    setState("processing");
    
    try {
      // Criar FormData apenas com os arquivos de exame (sem áudio)
      const formData = new FormData();
      
      // Adicionar arquivos de exame ao FormData
      examFiles.forEach((file) => {
        formData.append('examFiles', file);
      });
      
      // Enviar via API route usando FormData
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar exames');
      }
      
      const data = await response.json();

      // Verificar se houve erro
      if ('error' in data) {
        toast.error("Erro ao processar", {
          description: data.error,
        });
        setIsProcessing(false);
        setIsExamsOnlyMode(false);
        setState("initial");
        return;
      }

      // Preencher automaticamente os campos estruturados
      setPatientData(prev => ({
        ...prev,
        nome: data.nome || prev.nome,
        idade: data.idade || prev.idade,
        queixa: data.queixa || prev.queixa,
        diagnostico: data.diagnostico || prev.diagnostico,
        conduta: data.conduta || prev.conduta
      }));
      
      // Preencher transcrição técnica (evolução baseada nos exames)
      setTranscription(data.technicalTranscription || data.transcricao_corrigida || "");
      
      // Preencher análise de exames (separado)
      setExamsText(data.examsAnalysis || "");
      
      setIsProcessing(false);
      setState("review");
      setStep('form'); // Mudar para tela de formulário
      
      toast.success("Exames processados!", {
        description: "A IA analisou os arquivos anexados e gerou a evolução.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao processar exames", {
        description: "Tente novamente.",
      });
      setIsProcessing(false);
      setIsExamsOnlyMode(false);
      setState("initial");
    }
  };

  // ========== FUNÇÕES DO FLUXO INVERSO (PÁGINA DE EDIÇÃO) ==========
  
  // Iniciar gravação de áudio adicional na página de edição
  const startAdditionalRecording = async () => {
    try {
      setAdditionalRawTranscription("");
      additionalFinalTranscriptRef.current = "";
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const audioBlob = new Blob(chunks, { type: "audio/wav" });
        processAdditionalAudio(audioBlob);
      };

      recorder.start();
      setAdditionalAudioRecorder(recorder);
      
      // Criar nova instância do Speech Recognition para o áudio adicional
      if (typeof window !== "undefined") {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          const recognitionInstance = new SpeechRecognition() as SpeechRecognition;
          recognitionInstance.continuous = true;
          recognitionInstance.interimResults = true;
          recognitionInstance.lang = "pt-BR";

          recognitionInstance.onresult = (event: SpeechRecognitionEvent) => {
            let interimTranscript = "";
            let finalTranscript = additionalFinalTranscriptRef.current;

            for (let i = event.resultIndex; i < event.results.length; i++) {
              const transcript = event.results[i][0].transcript;
              if (event.results[i].isFinal) {
                finalTranscript += transcript + " ";
              } else {
                interimTranscript += transcript;
              }
            }

            additionalFinalTranscriptRef.current = finalTranscript;
            setAdditionalRawTranscription(finalTranscript + interimTranscript);
          };

          recognitionInstance.start();
          setAdditionalRecognition(recognitionInstance);
        }
      }
      
      setIsAddingAudio(true);
    } catch (err) {
      toast.error("Erro ao acessar microfone", {
        description: "Verifique as permissões do navegador.",
      });
    }
  };

  // Parar gravação de áudio adicional
  const stopAdditionalRecording = () => {
    if (additionalAudioRecorder) {
      additionalAudioRecorder.stop();
      // Parar todas as tracks do stream
      additionalAudioRecorder.stream.getTracks().forEach(track => track.stop());
    }
    if (additionalRecognition) {
      additionalRecognition.stop();
    }
    setIsAddingAudio(false);
    setIsProcessingAdditional(true);
  };

  // Processar áudio adicional e mesclar com texto existente
  const processAdditionalAudio = async (audioBlob: Blob) => {
    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'audio.wav');
      formData.append('existingContent', transcription || "");
      formData.append('mergeMode', 'true');
      
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar áudio adicional');
      }
      
      const data = await response.json();

      // Mesclar dados do paciente (não sobrescrever se já existir)
      setPatientData(prev => ({
        ...prev,
        nome: prev.nome || data.nome || "",
        idade: prev.idade || data.idade || "",
        queixa: prev.queixa || data.queixa || "",
        diagnostico: prev.diagnostico || data.diagnostico || "",
        conduta: prev.conduta || data.conduta || ""
      }));
      
      // Mesclar transcrição (adicionar ao existente)
      const newTranscription = data.technicalTranscription || data.transcricao_corrigida || "";
      if (newTranscription) {
        setTranscription(prev => {
          if (!prev) return newTranscription;
          return prev + "\n\n--- Informações adicionais (áudio) ---\n\n" + newTranscription;
        });
      }
      
      setAdditionalRawTranscription("");
      toast.success("Áudio processado!", {
        description: "As informações foram adicionadas à evolução.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao processar áudio adicional");
    } finally {
      setIsProcessingAdditional(false);
    }
  };

  // Upload de arquivos adicionais na página de edição
  const handleAdditionalExamUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const currentCount = additionalExamFiles.length;
    const newFilesCount = files.length;

    if (currentCount + newFilesCount > 3) {
      toast.error("Limite de 3 arquivos excedido");
      event.target.value = '';
      return;
    }

    const filesArray = Array.from(files);
    setAdditionalExamFiles(prev => [...prev, ...filesArray]);
    event.target.value = '';
  };

  // Remover arquivo adicional
  const handleRemoveAdditionalExam = (index: number) => {
    setAdditionalExamFiles(prev => prev.filter((_, i) => i !== index));
  };

  // Processar exames adicionais e mesclar com texto existente
  const processAdditionalExams = async () => {
    if (additionalExamFiles.length === 0) {
      toast.error("Nenhum arquivo anexado");
      return;
    }
    
    setIsProcessingAdditional(true);
    
    try {
      const formData = new FormData();
      additionalExamFiles.forEach((file) => {
        formData.append('examFiles', file);
      });
      formData.append('existingContent', transcription || "");
      formData.append('mergeMode', 'true');
      
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar exames');
      }
      
      const data = await response.json();

      // Mesclar dados do paciente
      setPatientData(prev => ({
        ...prev,
        nome: prev.nome || data.nome || "",
        idade: prev.idade || data.idade || "",
        queixa: prev.queixa || data.queixa || "",
        diagnostico: prev.diagnostico || data.diagnostico || "",
        conduta: prev.conduta || data.conduta || ""
      }));
      
      // Adicionar análise de exames
      const newExamsText = data.examsAnalysis || data.technicalTranscription || "";
      if (newExamsText) {
        setExamsText(prev => {
          if (!prev) return newExamsText;
          return prev + "\n\n--- Exames adicionais ---\n\n" + newExamsText;
        });
      }
      
      setAdditionalExamFiles([]);
      toast.success("Exames processados!", {
        description: "As informações foram adicionadas à evolução.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao processar exames");
    } finally {
      setIsProcessingAdditional(false);
    }
  };

  // Revisar texto existente com IA
  const reviseWithAI = async () => {
    if (!transcription && !patientData.nome) {
      toast.error("Nada para revisar", {
        description: "Escreva algo antes de pedir revisão da IA.",
      });
      return;
    }
    
    setIsRevisingWithAI(true);
    
    try {
      // Montar o conteúdo para revisão
      const contentToRevise = `
Nome: ${patientData.nome || "Não informado"}
Idade: ${patientData.idade || "Não informada"}
Queixa: ${patientData.queixa || "Não informada"}
Diagnóstico: ${patientData.diagnostico || "Não informado"}
Conduta: ${patientData.conduta || "Não informada"}

Evolução:
${transcription || "Sem evolução escrita"}

${examsText ? `Exames:\n${examsText}` : ""}
      `.trim();
      
      const formData = new FormData();
      formData.append('revisionContent', contentToRevise);
      formData.append('revisionMode', 'true');
      
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao revisar');
      }
      
      const data = await response.json();

      // Atualizar campos com a revisão da IA
      if (data.nome) setPatientData(prev => ({ ...prev, nome: data.nome }));
      if (data.idade) setPatientData(prev => ({ ...prev, idade: data.idade }));
      if (data.queixa) setPatientData(prev => ({ ...prev, queixa: data.queixa }));
      if (data.diagnostico) setPatientData(prev => ({ ...prev, diagnostico: data.diagnostico }));
      if (data.conduta) setPatientData(prev => ({ ...prev, conduta: data.conduta }));
      
      if (data.technicalTranscription) {
        setTranscription(data.technicalTranscription);
      }
      
      if (data.examsAnalysis) {
        setExamsText(data.examsAnalysis);
      }
      
      toast.success("Texto revisado!", {
        description: "A IA organizou e otimizou as informações.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao revisar com IA");
    } finally {
      setIsRevisingWithAI(false);
    }
  };

  const handleGeneratePDF = async () => {
    setIsUploading(true);
    
    try {
      // Chamar Server Action para gerar PDF
      const result = await generatePDF({
        nome: patientData.nome,
        idade: patientData.idade,
        queixa: patientData.queixa,
        diagnostico: patientData.diagnostico,
        conduta: patientData.conduta,
        dataAtendimento: patientData.dataAtendimento,
        transcription: transcription,
        examsAnalysis: examsText || undefined, // Análise de exames (separada)
        professionalName: professionalData.nome,
        profession: professionalData.profissao,
        councilType: professionalData.conselho,
        councilNumber: professionalData.numeroConselho,
        officeAddress: professionalData.officeAddress,
        phone: professionalData.phone,
        email: professionalData.email,
        logo: logo,
      });

      if (!result.success || !result.pdfBase64 || !result.fileName) {
        toast.error(`Erro ao gerar PDF: ${result.error || 'Erro desconhecido'}`);
        setIsUploading(false);
        return;
      }

      // Criar link temporário para download automático
      const link = document.createElement('a');
      link.href = `data:application/pdf;base64,${result.pdfBase64}`;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Mostrar toast de sucesso
      if (result.emailSent && professionalData.email) {
        toast.success("PDF gerado e enviado!", {
          description: `O PDF foi baixado e enviado para ${professionalData.email}`,
        });
      } else if (professionalData.email) {
        toast.success("Download iniciado!", {
          description: "O PDF foi gerado. O email será enviado em breve.",
        });
      } else {
        toast.success("Download iniciado!", {
          description: "O PDF foi gerado e o download começou automaticamente.",
        });
      }
    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
      toast.error("Erro ao gerar PDF", {
        description: "Tente novamente.",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Barra de Navegação */}
          <div className="flex justify-between items-center w-full px-4 mb-4">
            {step === 'recording' ? (
              <>
                <Link 
                  href="/dashboard"
                  className="flex items-center gap-2 text-white/80 hover:text-white transition-colors"
                >
                  <ChevronLeft size={32} />
                  <span className="text-sm font-medium">Voltar</span>
                </Link>
                <button
                  onClick={() => setStep('form')}
                  className="flex items-center gap-2 text-white/80 hover:text-white transition-colors"
                >
                  <span className="text-sm font-medium">Vou escrever primeiro</span>
                  <ChevronRight size={32} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setStep('recording');
                    // Limpar dados do formulário se necessário
                    setTranscription("");
                    setPatientData({
                      nome: "",
                      idade: "",
                      queixa: "",
                      diagnostico: "",
                      conduta: "",
                      dataAtendimento: new Date().toLocaleDateString('pt-BR')
                    });
                  }}
                  className="flex items-center gap-2 text-white/80 hover:text-white transition-colors"
                >
                  <ChevronLeft size={32} />
                  <span className="text-sm font-medium">Voltar</span>
                </button>
                <div className="w-8 h-8" /> {/* Espaço vazio para equilíbrio */}
              </>
            )}
          </div>

          {/* Título Principal */}
          <h1 className="text-4xl font-bold text-slate-100 text-center mb-12">
            {step === 'recording' ? 'Nova Evolução' : 'Sua evolução transcrita pela IA'}
          </h1>

          {/* Área Centralizada - Botão de Gravação */}
          {step === 'recording' && (
          <div className="flex flex-col items-center justify-center min-h-[300px] space-y-8 mb-8">
            {state === "initial" && (
              <div className="flex flex-col items-center space-y-8">
                {/* Botão de Gravar com animação Lottie */}
                <Button
                  onClick={startRecording}
                  size="lg"
                  className="w-64 h-64 rounded-full transition-all hover:scale-105 border-0 p-0 flex items-center justify-center overflow-hidden bg-transparent"
                >
                  <Lottie animationData={recordingMicAnim} loop={true} className="w-full h-full" />
                </Button>
                
                <div className="flex flex-col items-center space-y-4 w-full max-w-2xl">
                  <div className="flex flex-col items-center space-y-2">
                    <p className="text-slate-100 text-3xl font-bold">Grave sua evolução com um áudio!</p>
                    <p className="text-white text-lg">(você também pode upar exames abaixo 😉)</p>
                  </div>
                  
                  {/* Card com instruções */}
                  <Card className="bg-slate-900/50 border-slate-800 w-full">
                    <CardContent className="pt-6 pb-6">
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0">
                          <div className="w-12 h-12 rounded-full bg-blue-600/20 flex items-center justify-center">
                            <Sparkles className="w-6 h-6 text-blue-400" />
                          </div>
                        </div>
                        <p className="text-slate-300 text-xl leading-relaxed flex-1">
                          Você pode gravar sua evolução com o nome, idade, queixa, diagnóstico, HMA, parametros e condutos de forma mais simples e a IA irá tratar e organizar.
                          <br />
                          <span className="font-bold">Se for anexar o arquivo, faça-o antes de gravar!</span>
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                  
                  {/* Upload de Exames (Movido para etapa inicial) */}
                  <Card className="bg-slate-900/50 border-slate-800 w-full mt-4">
                    <CardContent className="pt-6">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="examFile" className="text-slate-300 text-xl font-semibold">
                            Anexar Exame ou Laudo (Opcional) - A IA irá cruzar os dados
                            {examFiles.length > 0 && (
                              <span className="text-slate-400 ml-2">({examFiles.length}/3)</span>
                            )}
                          </Label>
                          
                          {/* Lista de arquivos anexados */}
                          {examFiles.length > 0 && (
                            <div className="space-y-2 mb-4">
                              {examFiles.map((file, index) => (
                                <div
                                  key={index}
                                  className="flex justify-between items-center bg-slate-800 p-2 rounded border border-slate-700"
                                >
                                  <p className="text-sm text-slate-300 truncate flex-1 mr-4">
                                    <span className="font-medium text-slate-100">{file.name}</span>
                                  </p>
                                  <button
                                    onClick={() => handleRemoveExam(index)}
                                    className="text-red-500 hover:text-red-700 cursor-pointer transition-colors flex-shrink-0"
                                    type="button"
                                    aria-label={`Remover arquivo ${file.name}`}
                                  >
                                    <X size={20} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          
                          <Input
                            id="examFile"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            multiple
                            onChange={handleExamUpload}
                            disabled={examFiles.length >= 3}
                            className="bg-slate-950 border-slate-700 text-slate-100 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                          {examFiles.length >= 3 && (
                            <p className="text-xs text-slate-400 mt-1">
                              Limite de 3 arquivos atingido. Remova um arquivo para adicionar outro.
                            </p>
                          )}
                        </div>
                        
                        {/* Botão para processar apenas com exames */}
                        {examFiles.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-slate-700">
                            <Button
                              onClick={processExamsOnly}
                              disabled={isProcessing}
                              className="w-full bg-blue-600 hover:bg-blue-700 text-white gap-2"
                            >
                              {isProcessing ? (
                                <>
                                  <Loader2 className="h-5 w-5 animate-spin" />
                                  Processando exames...
                                </>
                              ) : (
                                <>
                                  <FileText className="h-5 w-5" />
                                  Evoluir apenas com exame ({examFiles.length} {examFiles.length === 1 ? 'arquivo' : 'arquivos'})
                                </>
                              )}
                            </Button>
                            <p className="text-xs text-slate-400 mt-2 text-center">
                              A IA irá gerar uma evolução baseada apenas nos exames anexados
                            </p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
                
                {/* Rodapé com Branding */}
                <div className="text-center mt-12">
                  <p className="text-sm text-slate-500">
                    AI.Evolui Beta - Versão de Testes MVP.
                  </p>
                </div>
              </div>
            )}

            {state === "recording" && (
              <div className="flex flex-col items-center space-y-6 w-full">
                <div className="flex flex-col items-center animate-pulse">
                  <Button
                    onClick={stopRecording}
                    size="lg"
                    className="w-32 h-32 rounded-full bg-red-600 hover:bg-red-700 text-white shadow-2xl transition-all"
                  >
                    <Square className="w-20 h-20" />
                  </Button>
                  <div className="flex items-center gap-2 mt-4">
                    <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                    <p className="text-red-400 font-medium">Gravando...</p>
                  </div>
                </div>
                
                {/* Transcrição Bruta em Tempo Real */}
                {rawTranscription && (
                  <Card className="bg-slate-900 border-slate-800 w-full max-w-2xl mt-4">
                    <CardContent className="pt-6">
                      <p className="text-xs text-slate-400 mb-2">Transcrição em tempo real:</p>
                      <div className="bg-slate-950 border border-slate-700 rounded-lg p-4 min-h-[120px] max-h-[200px] overflow-y-auto">
                        <p className="text-slate-300 text-sm whitespace-pre-wrap">{rawTranscription}</p>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {state === "processing" && isProcessing && (
              <div className="flex flex-col items-center space-y-6 w-full">
                <Loader2 className="h-16 w-16 animate-spin text-sky-500" />
                <div className="text-center space-y-2">
                  <p className="text-slate-300 font-medium text-lg">
                    {isExamsOnlyMode 
                      ? "Analisando exames e gerando evolução..." 
                      : "Processando, limpando e estruturando os dados..."}
                  </p>
                  <p className="text-slate-400 text-sm">
                    {isExamsOnlyMode 
                      ? "A IA está lendo e extraindo informações dos arquivos anexados" 
                      : "A IA está analisando o áudio e organizando as informações"}
                  </p>
                </div>
              </div>
            )}

            {state === "review" && (
              <div className="flex flex-col items-center space-y-4">
                <div className="flex items-center gap-2 text-green-400">
                  <div className="w-3 h-3 bg-green-500 rounded-full" />
                  <p className="font-medium">Evolução processada com sucesso!</p>
                </div>
                <Button
                  onClick={() => {
                    setState("initial");
                    setTranscription("");
                    setExamsText("");
                    setRawTranscription("");
                    setIsProcessing(false);
                    setIsExamsOnlyMode(false);
                    finalTranscriptRef.current = "";
                    setPatientData({
                      nome: "",
                      idade: "",
                      queixa: "",
                      diagnostico: "",
                      conduta: "",
                      dataAtendimento: new Date().toLocaleDateString('pt-BR')
                    });
                    setProfessionalData({
                      nome: "",
                      profissao: "",
                      conselho: "",
                      numeroConselho: "",
                      officeAddress: "",
                      phone: "",
                      email: "",
                    });
                    setLogo(null);
                    setExamFiles([]);
                    // Limpar input de arquivo
                    const fileInput = document.getElementById('examFile') as HTMLInputElement;
                    if (fileInput) {
                      fileInput.value = '';
                    }
                  }}
                  className="w-20 h-20 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg transition-all"
                >
                  <RefreshCw className="w-10 h-10" />
                </Button>
              </div>
            )}
          </div>
          )}

          {/* Feedback de Sucesso na Etapa de Formulário */}
          {step === 'form' && (
            <div className="flex flex-col items-center space-y-4 mb-8">
              <p className="text-green-500 font-semibold text-center mb-4">
                Evolução processada com sucesso!
              </p>
              <Button
                onClick={() => {
                  setState("initial");
                  setStep('recording');
                  setTranscription("");
                  setRawTranscription("");
                  setIsProcessing(false);
                  setIsExamsOnlyMode(false);
                  finalTranscriptRef.current = "";
                  setPatientData({
                    nome: "",
                    idade: "",
                    queixa: "",
                    diagnostico: "",
                    conduta: "",
                    dataAtendimento: new Date().toLocaleDateString('pt-BR')
                  });
                  setProfessionalData({
                    nome: "",
                    profissao: "",
                    conselho: "",
                    numeroConselho: "",
                    officeAddress: "",
                    phone: "",
                    email: "",
                  });
                  setLogo(null);
                  setExamFiles([]);
                  // Limpar input de arquivo
                  const fileInput = document.getElementById('examFile') as HTMLInputElement;
                  if (fileInput) {
                    fileInput.value = '';
                  }
                }}
                className="w-20 h-20 bg-blue-600 hover:bg-blue-700 rounded-full flex items-center justify-center mx-auto mb-8 transition-all"
              >
                <RefreshCw size={40} className="text-white" />
              </Button>
            </div>
          )}

          {/* Campos Estruturados - ACIMA da Transcrição */}
          {(state === "review" || step === 'form') && (
            <Card className="bg-slate-900 border-slate-800 mb-6">
              <CardHeader>
                <CardTitle className="text-slate-100">Dados do Paciente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="nome" className="text-slate-300">Nome</Label>
                    <Input
                      id="nome"
                      value={patientData.nome}
                      onChange={(e) => setPatientData({...patientData, nome: e.target.value})}
                      className="bg-slate-950 border-slate-700 text-slate-100"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="idade" className="text-slate-300">Idade</Label>
                    <Input
                      id="idade"
                      value={patientData.idade}
                      onChange={(e) => setPatientData({...patientData, idade: e.target.value})}
                      className="bg-slate-950 border-slate-700 text-slate-100"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="queixa" className="text-slate-300">Queixa Principal</Label>
                  <Input
                    id="queixa"
                    value={patientData.queixa}
                    onChange={(e) => setPatientData({...patientData, queixa: e.target.value})}
                    className="bg-slate-950 border-slate-700 text-slate-100"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="diagnostico" className="text-slate-300">Diagnóstico</Label>
                  <Input
                    id="diagnostico"
                    value={patientData.diagnostico}
                    onChange={(e) => setPatientData({...patientData, diagnostico: e.target.value})}
                    className="bg-slate-950 border-slate-700 text-slate-100"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="conduta" className="text-slate-300">Conduta</Label>
                  <Input
                    id="conduta"
                    value={patientData.conduta}
                    onChange={(e) => setPatientData({...patientData, conduta: e.target.value})}
                    className="bg-slate-950 border-slate-700 text-slate-100"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Botões de Acréscimo na Página de Edição (Fluxo Inverso) */}
          {step === 'form' && (
            <Card className="bg-slate-900/50 border-slate-800 mb-6">
              <CardContent className="pt-6">
                <div className="space-y-4">
                  <p className="text-slate-400 text-sm text-center">
                    Ferramentas opcionais para enriquecer sua evolução
                  </p>
                  
                  <div className="flex flex-wrap gap-3 justify-center">
                    {/* Botão Acrescentar com Áudio */}
                    {!isAddingAudio ? (
                      <Button
                        onClick={startAdditionalRecording}
                        disabled={isProcessingAdditional || isRevisingWithAI}
                        className="bg-blue-600 hover:bg-blue-700 gap-2"
                        size="sm"
                      >
                        <Mic className="h-4 w-4" />
                        Acrescentar com áudio
                      </Button>
                    ) : (
                      <Button
                        onClick={stopAdditionalRecording}
                        className="bg-red-600 hover:bg-red-700 gap-2 animate-pulse"
                        size="sm"
                      >
                        <Square className="h-4 w-4" />
                        Parar gravação
                      </Button>
                    )}
                    
                    {/* Botão Anexar Exames */}
                    <div className="relative">
                      <input
                        type="file"
                        id="additionalExamFile"
                        accept=".pdf,.jpg,.jpeg,.png"
                        multiple
                        onChange={handleAdditionalExamUpload}
                        disabled={additionalExamFiles.length >= 3 || isProcessingAdditional || isRevisingWithAI}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <Button
                        disabled={additionalExamFiles.length >= 3 || isProcessingAdditional || isRevisingWithAI}
                        className="bg-purple-600 hover:bg-purple-700 gap-2 pointer-events-none"
                        size="sm"
                      >
                        <Upload className="h-4 w-4" />
                        Anexar exames
                        {additionalExamFiles.length > 0 && (
                          <span className="bg-purple-800 px-1.5 py-0.5 rounded text-xs">
                            {additionalExamFiles.length}
                          </span>
                        )}
                      </Button>
                    </div>
                    
                    {/* Botão Revisar com IA */}
                    <Button
                      onClick={reviseWithAI}
                      disabled={isRevisingWithAI || isProcessingAdditional || isAddingAudio}
                      className="bg-emerald-600 hover:bg-emerald-700 gap-2"
                      size="sm"
                    >
                      {isRevisingWithAI ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Revisando...
                        </>
                      ) : (
                        <>
                          <Wand2 className="h-4 w-4" />
                          Revisar com IA
                        </>
                      )}
                    </Button>
                  </div>
                  
                  {/* Transcrição em tempo real do áudio adicional */}
                  {isAddingAudio && (
                    <div className="mt-4">
                      <div className="flex items-center gap-2 justify-center mb-2">
                        <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                        <p className="text-red-400 text-sm">Gravando áudio adicional...</p>
                      </div>
                      {additionalRawTranscription && (
                        <div className="bg-slate-950 border border-slate-700 rounded-lg p-3 max-h-32 overflow-y-auto">
                          <p className="text-slate-300 text-sm">{additionalRawTranscription}</p>
                        </div>
                      )}
                    </div>
                  )}
                  
                  {/* Processando adicional */}
                  {isProcessingAdditional && (
                    <div className="flex items-center gap-2 justify-center mt-4">
                      <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
                      <p className="text-slate-300 text-sm">Processando informações...</p>
                    </div>
                  )}
                  
                  {/* Lista de arquivos adicionais anexados */}
                  {additionalExamFiles.length > 0 && (
                    <div className="space-y-2 mt-4">
                      <p className="text-slate-400 text-xs text-center">Arquivos para processar:</p>
                      {additionalExamFiles.map((file, index) => (
                        <div
                          key={index}
                          className="flex justify-between items-center bg-slate-800 p-2 rounded border border-slate-700"
                        >
                          <p className="text-sm text-slate-300 truncate flex-1 mr-4">{file.name}</p>
                          <button
                            onClick={() => handleRemoveAdditionalExam(index)}
                            className="text-red-500 hover:text-red-700 transition-colors"
                            type="button"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                      <Button
                        onClick={processAdditionalExams}
                        disabled={isProcessingAdditional}
                        className="w-full bg-purple-600 hover:bg-purple-700 gap-2 mt-2"
                        size="sm"
                      >
                        {isProcessingAdditional ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Processando...
                          </>
                        ) : (
                          <>
                            <FileText className="h-4 w-4" />
                            Processar {additionalExamFiles.length} arquivo(s)
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Área de Transcrição Técnica - ABAIXO dos campos */}
          {(state === "review" || step === 'form') && (
            <Card className="bg-slate-900 border-slate-800 mb-6">
              <CardHeader>
                <CardTitle className="text-slate-100">Transcrição Técnica (IA)</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  className="h-64 resize-none bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500"
                  value={transcription}
                  onChange={(e) => setTranscription(e.target.value)}
                  placeholder="A transcrição corrigida aparecerá aqui..."
                />
              </CardContent>
            </Card>
          )}

          {/* Área de Exames Complementares - Separada da transcrição técnica */}
          {(state === "review" || step === 'form') && examsText && (
            <Card className="bg-slate-900 border-slate-800 mb-6">
              <CardHeader>
                <CardTitle className="text-slate-100">Exames Complementares</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  className="h-64 resize-none bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500"
                  value={examsText}
                  onChange={(e) => setExamsText(e.target.value)}
                  placeholder="A análise dos exames complementares aparecerá aqui..."
                />
              </CardContent>
            </Card>
          )}

          {/* Formulário de Dados Profissionais */}
          {(state === "review" || step === 'form') && (
            <Card className="bg-slate-900 border-slate-800 mb-6">
              <CardHeader>
                <CardTitle className="text-slate-100">Dados Profissionais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="professionalName" className="text-slate-300">
                      Nome do Profissional
                    </Label>
                    <Input
                      id="professionalName"
                      type="text"
                      value={professionalData.nome}
                      onChange={(e) =>
                        setProfessionalData({ ...professionalData, nome: e.target.value })
                      }
                      className="bg-slate-950 border-slate-700 text-slate-100"
                      placeholder="Seu nome completo"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profession" className="text-slate-300">
                      Profissão
                    </Label>
                    <select
                      id="profession"
                      value={professionalData.profissao}
                      onChange={(e) => handleProfessionChange(e.target.value)}
                      className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    >
                      <option value="">Selecione sua profissão</option>
                      {PROFESSIONS.map((prof) => (
                        <option key={prof} value={prof}>
                          {prof}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="council" className="text-slate-300">
                      Conselho
                    </Label>
                    <Input
                      id="council"
                      type="text"
                      value={professionalData.conselho}
                      readOnly
                      className="bg-slate-800 border-slate-700 text-slate-400 cursor-not-allowed"
                      placeholder="Preenchido automaticamente"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="councilNumber" className="text-slate-300">
                      Número do Conselho
                    </Label>
                    <Input
                      id="councilNumber"
                      type="text"
                      value={professionalData.numeroConselho}
                      onChange={(e) =>
                        setProfessionalData({
                          ...professionalData,
                          numeroConselho: e.target.value,
                        })
                      }
                      className="bg-slate-950 border-slate-700 text-slate-100"
                      placeholder={councilNumberLabel}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="officeAddress" className="text-slate-300">
                    Local de Atendimento
                  </Label>
                  <Input
                    id="officeAddress"
                    type="text"
                    value={professionalData.officeAddress}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        officeAddress: e.target.value,
                      })
                    }
                    className="bg-slate-950 border-slate-700 text-slate-100"
                    placeholder="Ex: Rua Exemplo, 123 - São Paulo/SP"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-slate-300">
                    Telefone/WhatsApp
                  </Label>
                  <Input
                    id="phone"
                    type="text"
                    value={professionalData.phone}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        phone: e.target.value,
                      })
                    }
                    className="bg-slate-950 border-slate-700 text-slate-100"
                    placeholder="Ex: (11) 98765-4321"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-slate-300">
                    E-mail para envio
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={professionalData.email}
                    onChange={(e) =>
                      setProfessionalData({ ...professionalData, email: e.target.value })
                    }
                    className="bg-slate-950 border-slate-700 text-slate-100"
                    placeholder="seu@email.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="logo" className="text-slate-300">
                    Logo do Profissional (Opcional)
                  </Label>
                  {logo && (
                    <div className="mb-2">
                      <img
                        src={logo}
                        alt="Preview da logo"
                        className="w-20 h-20 object-contain rounded border border-slate-700 bg-slate-800 p-2"
                      />
                    </div>
                  )}
                  <Input
                    id="logo"
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="bg-slate-950 border-slate-700 text-slate-100 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Botão Gerar Documento */}
          {(state === "review" || step === 'form') && (
            <div className="flex justify-end">
              <Button
                onClick={handleGeneratePDF}
                size="lg"
                disabled={isUploading}
                className="bg-green-600 hover:bg-green-700 gap-2 disabled:opacity-50"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Gerando PDF...
                  </>
                ) : (
                  <>
                    <FileText className="h-5 w-5" />
                    Gerar Documento
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
