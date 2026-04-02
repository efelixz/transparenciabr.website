/**
 * Sistema de validação e scoring de confiança
 * Validação de dados, detecção de anomalias, score de integridade
 */

// ============================================================================
// TIPOS
// ============================================================================

export interface ValidationRule {
  field: string;
  validate: (value: any, record?: any) => ValidationResult;
  priority: number;
}

export interface ValidationResult {
  isValid: boolean;
  confidence: number;
  error?: string;
  details?: string;
}

export interface FieldValidation {
  field: string;
  value: string | null;
  isValid: boolean;
  confidenceScore: number;
  rules: ValidationResult[];
  suggestedValue?: string;
  timestamp: string;
}

export interface RecordIntegrityScore {
  overallScore: number; // 0-1
  integrityLevel: "alto" | "medio" | "baixo";
  completionPercentage: number;
  fieldsValidated: number;
  fieldsValid: number;
  fieldsByConfidence: {
    high: number; // > 0.8
    medium: number; // 0.5-0.8
    low: number; // < 0.5
  };
  anomalies: string[];
  recommendations: string[];
  timestamp: string;
}

// ============================================================================
// REGRAS DE VALIDAÇÃO
// ============================================================================

const validationRules: ValidationRule[] = [
  // EMAIL
  {
    field: "^email",
    validate: (value) => ({
      isValid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      confidence: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? 0.95 : 0,
      error: "Formato de email inválido",
    }),
    priority: 1,
  },

  // TELEFONE (múltiplos formatos)
  {
    field: "telefone|phone|contato",
    validate: (value) => {
      const validFormats =
        /^(\+55)?\s?(\d{2})\s?(\d{4,5})-(\d{4})|(\d{10,11})$/.test(value);
      return {
        isValid: validFormats,
        confidence: validFormats ? 0.9 : 0,
        error: "Formato de telefone inválido",
      };
    },
    priority: 2,
  },

  // CPF
  {
    field: "cpf",
    validate: (value) => {
      const cleanCpf = value.replace(/\D/g, "");

      if (cleanCpf.length !== 11) {
        return {
          isValid: false,
          confidence: 0,
          error: "CPF deve ter 11 dígitos",
        };
      }

      // Validação de dígito verificador (algoritmo oficial)
      let sum = 0;
      let remainder;

      for (let i = 1; i <= 9; i++) {
        sum += parseInt(cleanCpf.substring(i - 1, i)) * (11 - i);
      }

      remainder = (sum * 10) % 11;
      if (remainder === 10 || remainder === 11) remainder = 0;
      if (remainder !== parseInt(cleanCpf.substring(9, 10))) {
        return {
          isValid: false,
          confidence: 0,
          error: "CPF com dígito verificador inválido",
        };
      }

      sum = 0;
      for (let i = 1; i <= 10; i++) {
        sum += parseInt(cleanCpf.substring(i - 1, i)) * (12 - i);
      }

      remainder = (sum * 10) % 11;
      if (remainder === 10 || remainder === 11) remainder = 0;
      if (remainder !== parseInt(cleanCpf.substring(10, 11))) {
        return {
          isValid: false,
          confidence: 0,
          error: "CPF com dígito verificador inválido",
        };
      }

      return {
        isValid: true,
        confidence: 0.98,
      };
    },
    priority: 3,
  },

  // DATA
  {
    field: "data|nascimento|birth",
    validate: (value) => {
      const dateRegex =
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})|(\d{4})-(\d{2})-(\d{2})$/;
      if (!dateRegex.test(value)) {
        return {
          isValid: false,
          confidence: 0,
          error: "Formato de data inválido",
        };
      }

      const date = new Date(value);
      const today = new Date();
      const age = today.getFullYear() - date.getFullYear();

      if (age < 18) {
        return {
          isValid: false,
          confidence: 0,
          error: "Pessoa deve ser maior de idade",
        };
      }

      if (age > 120) {
        return {
          isValid: false,
          confidence: 0.3,
          error: "Idade muito avançada, possível erro",
        };
      }

      return {
        isValid: true,
        confidence: 0.95,
      };
    },
    priority: 4,
  },

  // URL
  {
    field: "url|site|website|link",
    validate: (value) => {
      const urlRegex = /^https?:\/\/(?:www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_\+.~#?&//=]*)$/i;
      return {
        isValid: urlRegex.test(value),
        confidence: urlRegex.test(value) ? 0.9 : 0,
        error: "URL inválida",
      };
    },
    priority: 5,
  },

  // ESTADO (UF)
  {
    field: "estado|uf|state",
    validate: (value) => {
      const validStates = [
        "AC",
        "AL",
        "AP",
        "AM",
        "BA",
        "CE",
        "DF",
        "ES",
        "GO",
        "MA",
        "MT",
        "MS",
        "MG",
        "PA",
        "PB",
        "PR",
        "PE",
        "PI",
        "RJ",
        "RN",
        "RS",
        "RO",
        "RR",
        "SC",
        "SP",
        "SE",
        "TO",
      ];
      const isValid = validStates.includes(value.toUpperCase());
      return {
        isValid,
        confidence: isValid ? 0.98 : 0,
        error: "UF inválida",
      };
    },
    priority: 6,
  },

  // PARTIDO
  {
    field: "partido|party|partido_sigla|party_acronym",
    validate: (value) => {
      // Validação básica: 2-4 caracteres
      const isValid = /^[A-Z\d]{2,4}$/.test(value.toUpperCase());
      return {
        isValid,
        confidence: isValid ? 0.85 : 0.4,
        error: "Formato de sigla partidária inválida",
      };
    },
    priority: 7,
  },

  // NÚMERO (patrimônio, votos, etc)
  {
    field: "numero|valor|total|quantidade|votos|patrimonio",
    validate: (value) => {
      const numValue = parseFloat(String(value).replace(/[^\d.,-]/g, ""));
      const isValid =
        !isNaN(numValue) && numValue >= 0 && numValue < Number.MAX_SAFE_INTEGER;
      return {
        isValid,
        confidence: isValid ? 0.95 : 0,
        error: "Valor numérico inválido",
      };
    },
    priority: 8,
  },

  // BOOLEANO
  {
    field: "ativo|active|verificado|verified|eleito|elected",
    validate: (value) => {
      const boolValue = typeof value === "boolean" || /^(true|false|sim|não|yes|no|1|0)$/i.test(String(value));
      return {
        isValid: boolValue,
        confidence: boolValue ? 0.98 : 0,
        error: "Valor booleano inválido",
      };
    },
    priority: 9,
  },
];

// ============================================================================
// DETECTOR DE ANOMALIAS
// ============================================================================

export class AnomalyDetector {
  /**
   * Detecta inconsistências nos dados
   */
  static detectAnomalies(record: any): string[] {
    const anomalies: string[] = [];

    // Data de nascimento vs idade calculada
    if (record.data_nascimento && record.idade) {
      const birthDate = new Date(record.data_nascimento);
      const calculatedAge = new Date().getFullYear() - birthDate.getFullYear();

      if (Math.abs(calculatedAge - parseInt(record.idade)) > 2) {
        anomalies.push(
          "Discrepância entre data de nascimento e idade informada"
        );
      }
    }

    // Múltiplos IDs do mesmo tipo preenchidos
    if (record.id_camara && record.id_senado && record.id_wikidata) {
      // Normal, apenas note se todos estão preenchidos
    }

    // Foto sem URL válida
    if (record.foto_url && !record.foto_url.startsWith("http")) {
      anomalies.push("URL de foto inválida");
    }

    // Partido sem nome
    if (record.partido_sigla && !record.partido_nome) {
      anomalies.push("Sigla de partido sem nome completo");
    }

    // Patrimônio muito elevado sem fonte
    if (record.patrimonio_total_declarado && !record.patrimonio_status_coleta) {
      if (parseFloat(record.patrimonio_total_declarado) > 100000000) {
        anomalies.push("Patrimônio muito elevado sem confirmação de fonte");
      }
    }

    // Email duplicado
    if (record.email && record.email.length > 100) {
      anomalies.push("Email com comprimento suspeito");
    }

    // Datas em ordem ilógica
    if (
      record.data_inicio &&
      record.data_fim &&
      new Date(record.data_inicio) > new Date(record.data_fim)
    ) {
      anomalies.push("Data de início posterior a data de fim");
    }

    return anomalies;
  }
}

// ============================================================================
// VALIDADOR PRINCIPAL
// ============================================================================

export class FieldValidator {
  /**
   * Valida um campo contra todas as regras aplicáveis
   */
  static validate(field: string, value: any, record?: any): FieldValidation {
    if (!value) {
      return {
        field,
        value: null,
        isValid: false,
        confidenceScore: 0,
        rules: [],
        timestamp: new Date().toISOString(),
      };
    }

    const applicableRules = validationRules.filter((rule) => {
      const patterns = rule.field.split("|");
      return patterns.some((pattern) =>
        field.toLowerCase().match(pattern.toLowerCase())
      );
    });

    const results = applicableRules.map((rule) => rule.validate(value, record));

    const isValid = results.every((r) => r.isValid);
    const avgConfidence =
      results.length > 0
        ? results.reduce((sum, r) => sum + r.confidence, 0) / results.length
        : 0.5;

    return {
      field,
      value: String(value),
      isValid,
      confidenceScore: avgConfidence,
      rules: results,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Valida múltiplos campos
   */
  static validateRecord(record: any): FieldValidation[] {
    const validations: FieldValidation[] = [];

    for (const [field, value] of Object.entries(record)) {
      if (value !== null && value !== undefined && value !== "") {
        validations.push(this.validate(field, value, record));
      }
    }

    return validations;
  }
}

// ============================================================================
// CALCULATOR DE SCORE DE INTEGRIDADE
// ============================================================================

export class IntegrityScoreCalculator {
  /**
   * Calcula score geral de integridade do registro
   */
  static calculateScore(record: any): RecordIntegrityScore {
    const validations = FieldValidator.validateRecord(record);
    const anomalies = AnomalyDetector.detectAnomalies(record);

    const fieldsValidated = validations.length;
    const fieldsValid = validations.filter((v) => v.isValid).length;
    const avgConfidence =
      validations.length > 0
        ? validations.reduce((sum, v) => sum + v.confidenceScore, 0) /
          validations.length
        : 0;

    const highConfidence = validations.filter((v) => v.confidenceScore > 0.8)
      .length;
    const mediumConfidence = validations.filter(
      (v) => v.confidenceScore >= 0.5 && v.confidenceScore <= 0.8
    ).length;
    const lowConfidence = validations.filter((v) => v.confidenceScore < 0.5)
      .length;

    // Calcula confiança geral
    let overallScore = avgConfidence * 0.7; // 70% baseado em validação
    overallScore += (fieldsValid / (fieldsValidated || 1)) * 0.2; // 20% taxa ainda de acertos
    overallScore -= anomalies.length * 0.05; // Desconta por anomalias

    overallScore = Math.max(0, Math.min(1, overallScore)); // Clamp 0-1

    // Determina nível de integridade
    let integrityLevel: "alto" | "medio" | "baixo";
    if (overallScore > 0.8) integrityLevel = "alto";
    else if (overallScore > 0.5) integrityLevel = "medio";
    else integrityLevel = "baixo";

    // Gera recomendações
    const recommendations: string[] = [];
    if (fieldsValid / (fieldsValidated || 1) < 0.5) {
      recommendations.push("Muitos campos inválidos. Revisar dados.");
    }
    if (anomalies.length > 0) {
      recommendations.push(`Detectadas ${anomalies.length} anomalias.`);
    }
    if (lowConfidence > highConfidence) {
      recommendations.push(
        "Maioria dos campos com baixa confiança. Revalidar contra fontes primárias."
      );
    }

    return {
      overallScore,
      integrityLevel,
      completionPercentage:
        Object.keys(record).filter((k) => record[k] != null).length /
        Object.keys(record).length,
      fieldsValidated,
      fieldsValid,
      fieldsByConfidence: {
        high: highConfidence,
        medium: mediumConfidence,
        low: lowConfidence,
      },
      anomalies,
      recommendations,
      timestamp: new Date().toISOString(),
    };
  }
}
