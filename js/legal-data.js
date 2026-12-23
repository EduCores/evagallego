/* ==========================================================================
   Datos Jurídicos Oficiales + Catálogo Eva Gallegos (Clean-Room)
   Preparado para migrar a Supabase + BCN LeyChile + OpenRouter
   ========================================================================== */

window.EG_DATA = (function () {
  const WA_NUMBER = "56993640469";
  const UTM_VALUE = 71721;

  const LAWYERS = {
    LE: {
      code: "LE",
      name: "Luis Selim Eva Torres",
      short: "Luis Selim Eva",
      role: "Civil y comercial",
      area: "Juicios civiles, cobranzas, arriendos y contratos comerciales",
      photo: "assets/luis-selim.jpg",
      bio: "Abogado litigante dedicado a causas civiles, cobranzas judiciales y extrajudiciales, juicios de arrendamiento y conflictos contractuales entre empresas y particulares."
    },
    PG: {
      code: "PG",
      name: "Patricio Nicolás Gallegos Valenzuela",
      short: "Patricio Gallegos",
      role: "Societario y laboral",
      area: "Sociedades, derecho laboral y registro de marcas ante INAPI",
      photo: "assets/patricio-gallegos.jpg",
      bio: "Abogado enfocado en derecho laboral (trabajadores y empleadores), constitución y restructuración de sociedades, contratos y propiedad industrial ante INAPI."
    },
    AL: {
      code: "AL",
      name: "Consorcio Jurídico Eva Gallegos",
      short: "Consorcio jurídico",
      role: "Equipo multidisciplinario",
      area: "Coordinación civil, comercial, societaria y laboral"
    }
  };

  /* Biblioteca Legal (12 fuentes oficiales de PG-Panel-Abogado_1.html + prompts rápidos) */
  const LEGAL_LIBRARY = [
    {
      id: "codigo-civil",
      kind: "Código",
      icon: "fi-rr-document-signed",
      title: "Código Civil",
      subtitle: "Obligaciones, contratos, sucesiones",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=172986",
      quickPrompt: "¿Cuáles son los requisitos de validez de un contrato y los efectos del incumplimiento según el Código Civil chileno?"
    },
    {
      id: "codigo-trabajo",
      kind: "Código",
      icon: "fi-rr-briefcase",
      title: "Código del Trabajo",
      subtitle: "DFL 1 de 2003",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=207436",
      quickPrompt: "Me despidieron por necesidades de la empresa (art. 161). ¿Qué plazo tengo para demandar y qué indemnizaciones me corresponden?"
    },
    {
      id: "codigo-penal",
      kind: "Código",
      icon: "fi-rr-shield-exclamation",
      title: "Código Penal",
      subtitle: "Delitos y penas",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=1984",
      quickPrompt: "¿Cómo operan los plazos de prescripción de la acción penal en crímenes, simples delitos y faltas según el Código Penal?"
    },
    {
      id: "cpp",
      kind: "Código",
      icon: "fi-rr-gavel",
      title: "Código Procesal Penal",
      subtitle: "Ley 19.696",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=176595",
      quickPrompt: "¿Cuáles son los derechos del imputado y las salidas alternativas principales en el Código Procesal Penal?"
    },
    {
      id: "cpc",
      kind: "Código",
      icon: "fi-rr-scale",
      title: "Código de Procedimiento Civil",
      subtitle: "Juicio ordinario y ejecutivo",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=22740",
      quickPrompt: "¿Qué plazo existe para contestar una demanda en juicio ordinario y para oponer excepciones en un juicio ejecutivo?"
    },
    {
      id: "ley-19947",
      kind: "Ley",
      icon: "fi-rr-rings-wedding",
      title: "Nueva Ley de Matrimonio Civil",
      subtitle: "Ley 19.947 · divorcio",
      url: "https://www.bcn.cl/leychile/navegar?idLey=19947",
      quickPrompt: "¿Cuáles son los requisitos y plazos de cese de convivencia para tramitar un divorcio de mutuo acuerdo o unilateral en Chile?"
    },
    {
      id: "ley-19968",
      kind: "Ley",
      icon: "fi-rr-family",
      title: "Tribunales de Familia",
      subtitle: "Ley 19.968",
      url: "https://www.bcn.cl/leychile/navegar?idLey=19968",
      quickPrompt: "¿En qué materias es obligatoria la mediación previa antes de demandar ante los Tribunales de Familia?"
    },
    {
      id: "ley-14908",
      kind: "Ley",
      icon: "fi-rr-hand-holding-usd",
      title: "Abandono de familia y pago de pensiones",
      subtitle: "Ley 14.908 · alimentos",
      url: "https://www.bcn.cl/leychile/navegar?idLey=14908",
      quickPrompt: "¿Cómo se calcula la pensión de alimentos mínima y qué medidas de apremio proceden ante el incumplimiento?"
    },
    {
      id: "ley-20886",
      kind: "Ley",
      icon: "fi-rr-file-signature",
      title: "Tramitación electrónica",
      subtitle: "Ley 20.886",
      url: "https://www.bcn.cl/leychile/navegar?idLey=20886",
      quickPrompt: "¿Cómo funciona la notificación electrónica y el patrocinio/poder mediante firma electrónica en la Ley 20.886?"
    },
    {
      id: "ojv",
      kind: "Portal",
      icon: "fi-rr-landmark-alt",
      title: "Oficina Judicial Virtual",
      subtitle: "Causas, escritos, Clave Única",
      url: "https://oficinajudicialvirtual.pjud.cl/",
      quickPrompt: "¿Cómo puedo revisar el estado de una causa judicial o ingresar escritos a través de la Oficina Judicial Virtual con Clave Única?"
    },
    {
      id: "jurisprudencia",
      kind: "Portal",
      icon: "fi-rr-search-alt",
      title: "Buscador de jurisprudencia",
      subtitle: "Sentencias del Poder Judicial",
      url: "https://juris.pjud.cl/",
      quickPrompt: "Busca criterios recientes de la Corte Suprema sobre despido injustificado y nulidad del despido (Ley Bustos)."
    },
    {
      id: "diario-oficial",
      kind: "Portal",
      icon: "fi-rr-newspaper",
      title: "Diario Oficial",
      subtitle: "Publicaciones y normas recientes",
      url: "https://www.diariooficial.interior.gob.cl/",
      quickPrompt: "¿Qué trámites societarios (SpA, Ltda.) requieren publicación en el Diario Oficial y en qué plazo?"
    }
  ];

  /* Corpus jurídico simulado para RAG verificable (con citas literales y URLs reales) */
  const LEGAL_CORPUS = [
    {
      id: "ct-168",
      source: "Código del Trabajo",
      ref: "Art. 168",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=207436",
      tags: ["despido", "laboral", "trabajo", "finiquito", "indemnizacion", "161", "168", "plazo", "necesidades"],
      excerpt: "El trabajador cuyo contrato termine por aplicación de una o más de las causales establecidas en los artículos 159, 160 y 161, y que considere que dicha aplicación es injustificada, indebida o improcedente, podrá recurrir al juzgado competente dentro del plazo de sesenta días hábiles, contado desde la separación, a fin de que éste así lo declare. Si se declara improcedente el art. 161, el recargo legal es del 30% sobre la indemnización por años de servicio."
    },
    {
      id: "ct-162",
      source: "Código del Trabajo",
      ref: "Art. 162 (Ley Bustos)",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=207436",
      tags: ["despido", "cotizaciones", "nulidad", "bustos", "carta", "laboral", "aviso"],
      excerpt: "Para proceder al despido de un trabajador por alguna de las causales a que se refieren los incisos precedentes o el artículo anterior, el empleador le deberá informar por escrito el estado de pago de las cotizaciones previsionales devengadas hasta el último día del mes anterior al del despido. Si el empleador no hubiere efectuado el integro de dichas cotizaciones, el despido no producirá el efecto de poner término al contrato de trabajo."
    },
    {
      id: "cc-1545",
      source: "Código Civil",
      ref: "Arts. 1445, 1489 y 1545",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=172986",
      tags: ["contrato", "civil", "incumplimiento", "obligaciones", "resolucion", "perjuicios", "validez"],
      excerpt: "Art. 1545: Todo contrato legalmente celebrado es una ley para los contratantes, y no puede ser invalidado sino por su consentimiento mutuo o por causas legales. Art. 1489: En los contratos bilaterales va envuelta la condición resolutoria de no cumplirse por uno de los contratantes lo pactado, pudiendo pedir la resolución o el cumplimiento del contrato, con indemnización de perjuicios."
    },
    {
      id: "ley-18101",
      source: "Ley 18.101 · Arrendamiento (mod. Ley 21.461)",
      ref: "Arts. 8 y 18-A (Procedimiento Monitorio)",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=29526",
      tags: ["arriendo", "arrendatario", "desalojo", "renta", "devuelveme", "casa", "restitucion", "monitorio"],
      excerpt: "La Ley 21.461 incorporó el procedimiento monitorio de cobro de rentas y restitución del inmueble: acogida la demanda, el tribunal ordena requerir de pago al deudor y le otorga un plazo de 10 días corridos para pagar las rentas adeudadas más intereses y costas, o formular oposición fundada; en caso contrario, se ordena el lanzamiento."
    },
    {
      id: "cpc-258",
      source: "Código de Procedimiento Civil",
      ref: "Arts. 258, 434 y 459",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=22740",
      tags: ["demanda", "plazo", "contestar", "ejecutivo", "ordinario", "excepciones", "factura", "pagare", "cobranza", "deuda"],
      excerpt: "En el juicio ordinario el término de emplazamiento para contestar la demanda es de 18 días hábiles (art. 258). En el juicio ejecutivo (títulos ejecutivos del art. 434 como pagarés, cheques o facturas irrevocables), el ejecutado tiene 8 días hábiles desde el requerimiento de pago para oponer excepciones (art. 459)."
    },
    {
      id: "ley-19947-55",
      source: "Ley 19.947 · Matrimonio Civil",
      ref: "Art. 55 (Divorcio)",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idLey=19947",
      tags: ["divorcio", "matrimonio", "cese", "convivencia", "familia", "unilateral", "mutuo"],
      excerpt: "El divorcio será decretado por el juez si ambos cónyuges lo solicitan de común acuerdo y acreditan que ha cesado su convivencia durante un lapso mayor de un año. Si lo solicita uno solo de los cónyuges (divorcio unilateral), se exige un cese efectivo de la convivencia de al menos tres años."
    },
    {
      id: "ley-19968-106",
      source: "Ley 19.968 · Tribunales de Familia",
      ref: "Art. 106 (Mediación previa)",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idLey=19968",
      tags: ["familia", "mediacion", "alimentos", "cuidado", "visitas", "relacion directa"],
      excerpt: "Las causas relativas al derecho de alimentos, cuidado personal y al derecho de los padres e hijos e hijas que vivan separados a mantener una relación directa y regular deberán someterse a un procedimiento de mediación previo a la interposición de la demanda."
    },
    {
      id: "ley-14908-3",
      source: "Ley 14.908 · Pensiones de Alimentos",
      ref: "Arts. 3, 14 y Registro Nacional de Deudores",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idLey=14908",
      tags: ["alimentos", "pension", "deudor", "apremio", "utm", "familia"],
      excerpt: "El monto mínimo de la pensión de alimentos equivale al 40% de un ingreso mínimo remuneracional para un hijo, o al 30% por cada hijo si son dos o más, fijándose en UTM. El incumplimiento de 3 cuotas consecutivas o 5 discontinuas habilita la inscripción en el Registro Nacional de Deudores y medidas de apremio (retención, arresto, arraigo)."
    },
    {
      id: "ley-20886-2",
      source: "Ley 20.886 · Tramitación Electrónica",
      ref: "Arts. 2, 7 y 8",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idLey=20886",
      tags: ["electronica", "ojv", "clave", "escritos", "patrocinio", "poder", "notificacion", "pjud"],
      excerpt: "Los escritos y documentos se ingresan electrónicamente a través de la Oficina Judicial Virtual (OJV) utilizando Clave Única o Firma Electrónica Avanzada. El patrocinio y poder puede constituirse mediante firma electrónica avanzada o simple ratificada por el ministro de fe."
    },
    {
      id: "cs-unif-2025",
      source: "Corte Suprema · 4ª Sala Laboral",
      ref: "Rol Unificación 18.420-2025",
      origin: "Poder Judicial · Jurisprudencia",
      date: "2025",
      url: "https://juris.pjud.cl/",
      tags: ["jurisprudencia", "corte suprema", "despido", "necesidades", "laboral", "unificacion", "bustos"],
      excerpt: "La causal de necesidades de la empresa (art. 161) exige hechos objetivos, graves y permanentes ajenos a la mera voluntad del empleador; la sola reorganización interna sin deterioro económico acreditado torna improcedente el despido y hace exigible el recargo del 30%."
    },
    {
      id: "cp-94",
      source: "Código Penal / Código Procesal Penal",
      ref: "Art. 94 CP · Arts. 237 y 241 CPP",
      origin: "BCN · LeyChile",
      date: "Vigente 2026",
      url: "https://www.bcn.cl/leychile/navegar?idNorma=1984",
      tags: ["penal", "prescripcion", "delito", "imputado", "salida alternativa", "suspension", "acuerdo reparatorio"],
      excerpt: "La acción penal prescribe en 15 años para crímenes con presidio perpetuo, 10 años para demás crímenes, 5 años para simples delitos y 6 meses para faltas (art. 94 CP). El CPP contempla como salidas alternativas principales la suspensión condicional del procedimiento (art. 237) y los acuerdos reparatorios (art. 241)."
    },
    {
      id: "spa-diario",
      source: "Ley 20.659 y Código de Comercio",
      ref: "Constitución SpA · Diario Oficial / RES",
      origin: "Diario Oficial / Ministerio de Economía",
      date: "Vigente 2026",
      url: "https://www.diariooficial.interior.gob.cl/",
      tags: ["spa", "empresa", "sociedad", "diario oficial", "notarial", "inapi", "marca", "constitucion"],
      excerpt: "En el régimen tradicional (escritura pública), el extracto de constitución o modificación de una SpA debe inscribirse en el Registro de Comercio y publicarse en el Diario Oficial dentro de 1 mes desde la escritura. En el Régimen Simplificado (Tu Empresa en un Día), el registro es digital sin publicación en el Diario Oficial."
    }
  ];

  /* Casos del cotizador de Eva Gallegos */
  const DEMAND_TYPES = [
    {
      id: "deuda",
      icon: "fi-rr-hand-holding-usd",
      title: "Me deben dinero",
      subtitle: "Facturas, cheques, pagarés",
      lawyer: "LE",
      priceLabel: "10–20% de lo recuperado",
      base: 450000,
      question: "¿Cuánto te deben aproximadamente?",
      kind: "amount",
      includes: [
        "Carta de cobro y gestión extrajudicial",
        "Demanda ejecutiva o de cobro si no hay pago",
        "Seguimiento hasta recuperar el dinero"
      ],
      docs: ["Facturas, cheques o pagarés impagos", "Contrato u orden de compra", "Correos o mensajes con el deudor"]
    },
    {
      id: "arriendo",
      icon: "fi-rr-home",
      title: "Mi arrendatario no paga",
      subtitle: "Término de arriendo y desalojo (Ley 21.461)",
      lawyer: "LE",
      priceLabel: "desde $500.000",
      base: 500000,
      question: "¿Cuántos meses de arriendo te deben?",
      kind: "choice",
      choices: ["1 a 2 meses", "3 a 5 meses", "6 meses o más"],
      includes: [
        "Demanda monitoria de término y cobro de rentas",
        "Restitución y lanzamiento del inmueble",
        "Representación en primera instancia"
      ],
      docs: ["Contrato de arriendo", "Comprobantes de pago o deuda", "Avisos al arrendatario"]
    },
    {
      id: "demandado",
      icon: "fi-rr-shield-exclamation",
      title: "Me demandaron",
      subtitle: "Defensa urgente en tribunales",
      lawyer: "LE",
      urgent: true,
      priceLabel: "desde $500.000",
      base: 500000,
      question: "¿Cuándo te notificaron la demanda?",
      kind: "choice",
      choices: ["Esta semana (urgente)", "Hace más de una semana", "Aún no me notifican", "No estoy seguro"],
      includes: [
        "Revisión inmediata de plazos procesales",
        "Contestación y estrategia de defensa",
        "Representación en primera instancia"
      ],
      docs: ["Copia o foto de la demanda", "Fecha de notificación", "Antecedentes del conflicto"]
    },
    {
      id: "laboral",
      icon: "fi-rr-briefcase",
      title: "Conflicto laboral",
      subtitle: "Despidos, finiquitos, tutela",
      lawyer: "PG",
      priceLabel: "desde $400.000",
      base: 400000,
      question: "¿Cuál es tu situación?",
      kind: "choice",
      choices: ["Soy trabajador", "Soy empleador"],
      includes: [
        "Revisión de despido, carta y finiquito",
        "Demanda o defensa ante Juzgado de Letras del Trabajo",
        "Representación en audiencias preparatoria y de juicio"
      ],
      docs: ["Contrato de trabajo", "Últimas 3 liquidaciones", "Carta de despido o finiquito"]
    },
    {
      id: "civil",
      icon: "fi-rr-scale",
      title: "Demanda civil o comercial",
      subtitle: "Contratos, daños, incumplimientos",
      lawyer: "LE",
      priceLabel: "desde $500.000 / instancia",
      base: 500000,
      question: "¿Qué monto está en juego aproximadamente?",
      kind: "amount",
      includes: [
        "Estudio de antecedentes y estrategia probatoria",
        "Redacción de demanda o defensa",
        "Representación completa por instancia"
      ],
      docs: ["Contratos o acuerdos", "Correos y actas", "Boletas, facturas o respaldos de perjuicios"]
    },
    {
      id: "otro",
      icon: "fi-rr-building",
      title: "Empresa, contrato o marca",
      subtitle: "SpA, pactos de socios, registro INAPI",
      lawyer: "PG",
      priceLabel: "desde $50.000",
      base: 90000,
      question: "¿Qué trámite necesitas?",
      kind: "choice",
      choices: ["Formar o modificar mi SpA", "Redactar o revisar un contrato", "Registrar marca en INAPI", "Asesoría mensual"],
      includes: [
        "Constitución y modificación de sociedades",
        "Redacción y auditoría de contratos comerciales/laborales",
        "Registro de marca ante INAPI"
      ],
      docs: ["Datos de socios o empresa", "Borrador de contrato si existe", "Nombre/logo de marca"]
    }
  ];

  /* Paquetes destacados (Ofertas) */
  const PACKS = [
    {
      id: "arranque",
      name: "Paquete Arranque",
      lawyer: "PG",
      price: 260000,
      oldPrice: 320000,
      badge: "Emprendedores",
      desc: "Todo para partir ordenado y protegido desde el día uno.",
      features: [
        "Constitución SpA digital exprés",
        "Registro de marca INAPI (1 clase)*",
        "1 contrato base (laboral o servicios)",
        "Tutoría online de 15 min incluida"
      ],
      note: "*Tasas fiscales INAPI aparte (1 UTM al presentar + 2 UTM al registrar)."
    },
    {
      id: "protegida",
      name: "Empresa Protegida",
      lawyer: "AL",
      price: 590000,
      oldPrice: 740000,
      featured: true,
      badge: "Más elegido",
      desc: "Blindaje societario, laboral y comercial para empresas en crecimiento.",
      features: [
        "Constitución notarial completa + extracto",
        "Pacto de socios a medida",
        "Registro de marca INAPI (1 clase)*",
        "3 contratos (trabajo, clientes y proveedores)",
        "Tutoría estratégica con ambos abogados"
      ],
      note: "*Tasas fiscales INAPI aparte."
    },
    {
      id: "cobro",
      name: "Cobro Seguro",
      lawyer: "LE",
      price: 450000,
      oldPrice: 550000,
      badge: "Cobranza",
      desc: "Recuperación de facturas, cheques o pagarés con éxito rebajado al 10%.",
      features: [
        "Carta formal y gestión extrajudicial",
        "Demanda ejecutiva en 1ª instancia",
        "Búsqueda de bienes y embargos",
        "Comisión de éxito reducida al 10% de lo recuperado"
      ],
      note: "Sin recuperación, no se cobra el porcentaje de éxito."
    }
  ];

  /* Tarifario completo interactivo */
  const TARIFF = [
    {
      id: "tutoria",
      name: "Tutoría online · 15 minutos",
      area: "Orientación",
      icon: "fi-rr-video-camera-alt",
      lawyer: "AL",
      price: 30000,
      note: "Videollamada con el abogado del área",
      desc: "Orientación jurídica directa por videollamada para resolver dudas puntuales y definir tu estrategia.",
      features: [
        "Evaluación inicial de viabilidad y riesgos",
        "Revisión de plazos legales vigentes",
        "Hoja de ruta práctica con próximos pasos"
      ]
    },
    {
      id: "ctrab",
      name: "Contrato de trabajo a medida",
      area: "Laboral",
      icon: "fi-rr-document-signed",
      lawyer: "PG",
      price: 50000,
      note: "Cláusulas actualizadas Ley 40 horas y Karin",
      desc: "Redacción personalizada conforme al Código del Trabajo vigente para proteger la relación laboral.",
      features: [
        "Cláusulas actualizadas a Ley 40 Horas y Ley Karin",
        "Anexos de teletrabajo, confidencialidad y jornada",
        "Prevención de multas ante la Dirección del Trabajo"
      ]
    },
    {
      id: "spa",
      name: "Constitución SpA digital exprés",
      area: "Societario",
      icon: "fi-rr-building",
      lawyer: "PG",
      price: 90000,
      note: "Régimen simplificado + inicio de actividades",
      desc: "Creación rápida de SpA mediante Registro de Empresas y Sociedades para operar con respaldo legal.",
      features: [
        "Estatutos a medida con giro y administración claros",
        "Tramitación en Tu Empresa en un Día + firma electrónica",
        "Guía para inicio de actividades ante el SII"
      ]
    },
    {
      id: "marca",
      name: "Registro de marca INAPI · 1 clase",
      area: "Marcas",
      icon: "fi-rr-registered",
      lawyer: "PG",
      price: 120000,
      note: "Más tasas fiscales INAPI (3 UTM)",
      desc: "Protección legal de tu marca comercial en Chile frente a terceros, desde la búsqueda hasta el registro.",
      features: [
        "Búsqueda previa de factibilidad y antecedentes",
        "Presentación de solicitud y seguimiento en INAPI",
        "Gestión de publicación en Diario Oficial y defensa formal"
      ]
    },
    {
      id: "mensual",
      name: "Asesoría jurídica mensual pyme",
      area: "Empresas",
      icon: "fi-rr-handshake",
      lawyer: "AL",
      price: 150000,
      note: "Consultas, revisión de contratos y laboral",
      desc: "Acompañamiento legal permanente para decisiones comerciales, tributarias y laborales diarias.",
      features: [
        "Consultas continuas con abogado asignado",
        "Revisión y redacción de contratos comerciales y laborales",
        "Prevención de contingencias ante DT, SII y clientes"
      ]
    },
    {
      id: "notarial",
      name: "Constitución notarial completa",
      area: "Societario",
      icon: "fi-rr-scroll",
      lawyer: "PG",
      price: 250000,
      note: "Escritura pública + extracto Diario Oficial",
      desc: "Constitución tradicional por escritura pública, ideal para estructuras societarias complejas o bancos.",
      features: [
        "Redacción de escritura pública y coordinación notarial",
        "Publicación de extracto en el Diario Oficial",
        "Inscripción en el Registro de Comercio (CBR)"
      ]
    },
    {
      id: "dem_lab",
      name: "Demanda o defensa laboral",
      area: "Laboral",
      icon: "fi-rr-briefcase",
      lawyer: "PG",
      price: 400000,
      note: "Primera instancia ante Juzgado del Trabajo",
      desc: "Representación judicial completa en primera instancia ante Juzgados de Letras del Trabajo.",
      features: [
        "Despido injustificado, tutela laboral y nulidad del despido",
        "Redacción de demanda o contestación y prueba documental",
        "Comparecencia en audiencias preparatoria y de juicio"
      ]
    },
    {
      id: "dem_arr",
      name: "Término de arriendo y desalojo",
      area: "Civil",
      icon: "fi-rr-home",
      lawyer: "LE",
      price: 500000,
      note: "Procedimiento monitorio Ley 21.461",
      desc: "Recuperación rápida de inmuebles y cobro de rentas, cuentas o gastos comunes impagos.",
      features: [
        "Procedimiento monitorio expedito bajo Ley 21.461",
        "Cobro de arriendos atrasados, cuentas y reajustes",
        "Gestión de lanzamiento judicial con auxilio de fuerza pública"
      ]
    },
    {
      id: "dem_civ",
      name: "Demanda o defensa civil/comercial",
      area: "Civil",
      icon: "fi-rr-scale",
      lawyer: "LE",
      price: 500000,
      note: "Honorario base por instancia",
      desc: "Litigación civil y comercial estratégica ante Juzgados Civiles y Cortes de Apelaciones.",
      features: [
        "Incumplimientos contractuales, indemnizaciones y cobranzas",
        "Defensa ante juicios ejecutivos, prescripción y tercerías",
        "Tramitación integral en Oficina Judicial Virtual (PJUD)"
      ]
    }
  ];

  /* Plantillas del Workspace Admin (Abogados) */
  const ADMIN_TEMPLATES = [
    {
      id: "tpl-despido",
      label: "Analizar despido (Art. 161)",
      category: "Laboral",
      prompt: "Analiza la procedencia de un despido por necesidades de la empresa (art. 161 CT) donde la carta solo invoca 'reestructuración interna' sin datos financieros, y detalla plazos del art. 168, recargo del 30% y eventual nulidad del despido (art. 162)."
    },
    {
      id: "tpl-arriendo",
      label: "Demanda monitoria arriendo",
      category: "Civil",
      prompt: "Redacta la estructura y fundamentos de derecho de una demanda monitoria de término de arrendamiento y cobro de rentas impagas conforme a la Ley 18.101 modificada por la Ley 21.461, incluyendo peticiones concretas."
    },
    {
      id: "tpl-contrato",
      label: "Auditoría de riesgos contractuales",
      category: "Comercial",
      prompt: "Revisa los riesgos principales en un contrato de prestación de servicios B2B bajo el Código Civil chileno (art. 1545 y 1489): cláusula penal, limitación de responsabilidad, término anticipado y competencia arbitral."
    },
    {
      id: "tpl-ejecutivo",
      label: "Excepciones juicio ejecutivo",
      category: "Cobranza",
      prompt: "Enumera el plazo para oponer excepciones en un juicio ejecutivo de cobro de facturas/pagaré conforme al art. 459 y 464 del CPC, y detalla los requisitos del título ejecutivo del art. 434."
    }
  ];

  const DEFAULT_PROJECTS = [
    {
      id: "proj-laboral-412",
      name: "RIT T-412-2026 · Despido 161",
      area: "Laboral",
      rit: "T-412-2026",
      court: "2° Juzgado de Letras del Trabajo de Santiago",
      instructions: "Enfocar análisis en insuficiencia de hechos en carta de despido (art. 162 y 454 N°1 CT) y solicitar recargo del 30% + devolución aporte AFC.",
      files: [
        { name: "Carta_Despido_Marzo2026.pdf", size: "412 KB", ocr: "Indexado (OCR OK)", pages: 2 },
        { name: "Liquidaciones_2025_2026.pdf", size: "1.1 MB", ocr: "Indexado (OCR OK)", pages: 6 }
      ]
    },
    {
      id: "proj-cobranza-spa",
      name: "Cobranza Facturas · Constructora Sur",
      area: "Civil / Cobranza",
      rit: "C-8814-2026",
      court: "14° Juzgado Civil de Santiago",
      instructions: "Preparar demanda ejecutiva por 4 facturas electrónicas irrevocables ($18.400.000). Verificar notificación y prescripción.",
      files: [
        { name: "Set_Facturas_Impagas_SII.pdf", size: "890 KB", ocr: "Indexado (OCR OK)", pages: 4 },
        { name: "Certificado_Cesion_SII.pdf", size: "220 KB", ocr: "Indexado (OCR OK)", pages: 1 }
      ]
    },
    {
      id: "proj-arriendo-nunoa",
      name: "Monitorio Arriendo · Ñuñoa",
      area: "Civil",
      rit: "C-1029-2026",
      court: "7° Juzgado Civil de Santiago",
      instructions: "Aplicar Ley 21.461 (procedimiento monitorio). 4 meses de renta impaga + gastos comunes.",
      files: [
        { name: "Contrato_Arriendo_Firmado.pdf", size: "640 KB", ocr: "Indexado (OCR OK)", pages: 5 }
      ]
    }
  ];

  function clp(n) {
    return "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");
  }

  function waUrl(msg) {
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg);
  }

  return {
    WA_NUMBER,
    UTM_VALUE,
    LAWYERS,
    LEGAL_LIBRARY,
    LEGAL_CORPUS,
    DEMAND_TYPES,
    PACKS,
    TARIFF,
    ADMIN_TEMPLATES,
    DEFAULT_PROJECTS,
    clp,
    waUrl
  };
})();
