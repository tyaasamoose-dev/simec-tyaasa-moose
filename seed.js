export const companies = ["TYAASA", "MOOSE"];

export const departmentsByCompany = {
  TYAASA: [
    "Dirección",
    "Operaciones Aceros",
    "Operaciones Cajas Secas",
    "Operaciones Refrigerados",
    "Mercado Libre",
    "Seguridad Vial",
    "Mantenimiento",
    "Servicio al Cliente",
    "Liquidaciones",
    "Tráfico",
    "Recursos Humanos",
    "Administración",
    "Patio / Aduana",
    "Almacén",
    "Calidad y Mejora Continua"
  ],
  MOOSE: [
    "Dirección",
    "Operaciones Refrigerados",
    "Dedicado Mars",
    "Servicio al Cliente",
    "Mantenimiento",
    "Tráfico",
    "Administración",
    "Patio",
    "Calidad y Mejora Continua"
  ]
};

export const default5S = [
  { key: "clasificar", label: "Clasificar", questions: [
    "El área conserva únicamente lo necesario.",
    "No existen materiales obsoletos o sin uso.",
    "Los documentos innecesarios fueron retirados.",
    "No hay acumulación de objetos fuera de lugar."
  ]},
  { key: "ordenar", label: "Ordenar", questions: [
    "Cada herramienta o material tiene lugar asignado.",
    "El área está señalizada correctamente.",
    "El material está identificado.",
    "Es fácil encontrar lo necesario."
  ]},
  { key: "limpiar", label: "Limpiar", questions: [
    "El área se encuentra limpia.",
    "No hay basura visible, polvo o residuos.",
    "No hay derrames o riesgos de limpieza.",
    "Existe rutina de limpieza."
  ]},
  { key: "estandarizar", label: "Estandarizar", questions: [
    "Hay procedimientos o estándares visibles.",
    "Existe checklist de control.",
    "Hay responsables definidos.",
    "Se mantiene el mismo estándar todos los días."
  ]},
  { key: "disciplina", label: "Disciplina", questions: [
    "El personal respeta los estándares.",
    "Se corrigen desviaciones rápidamente.",
    "El orden se mantiene durante el día.",
    "Existe cultura de mejora continua."
  ]}
];

export const statuses = ["Nuevo", "En análisis", "En proceso", "En espera", "Vencido", "Cerrado", "Cancelado"];
export const priorities = ["Baja", "Media", "Alta", "Crítica"];
export const riskLevels = ["Sin riesgo", "Bajo", "Medio", "Alto", "Crítico"];
export const categories = ["Pendiente", "Acuerdo", "Riesgo", "Inversión", "Oportunidad", "Desviación", "Hallazgo 5S", "Proyecto"];
