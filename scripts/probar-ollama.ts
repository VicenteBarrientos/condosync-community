import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const OLLAMA_URL = "http://localhost:11434";

interface OllamaModel {
  name: string;
  modified_at: string;
  size: number;
  digest: string;
  details: {
    format: string;
    family: string;
    families: string[] | null;
    parameter_size: string;
    quantization_level: string;
  };
}

interface ListModelsResponse {
  models: OllamaModel[];
}

async function testOllama() {
  console.log(`🔍 Intentando conectar con Ollama en: ${OLLAMA_URL}...`);

  let models: OllamaModel[] = [];
  try {
    const listRes = await fetch(`${OLLAMA_URL}/api/tags`);
    if (!listRes.ok) {
      throw new Error(`Error HTTP: ${listRes.status}`);
    }
    const data = (await listRes.json()) as ListModelsResponse;
    models = data.models || [];
  } catch (error: unknown) {
    console.error("\n❌ No se pudo conectar con Ollama.");
    console.error("Asegúrate de que Ollama esté abierto y ejecutándose en segundo plano.");
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error(`Error de conexión: ${errMsg}`);
    process.exit(1);
  }

  if (models.length === 0) {
    console.log("\n⚠️ ¡Ollama está corriendo, pero no tienes ningún modelo descargado!");
    console.log("Puedes descargar uno desde tu terminal corriendo, por ejemplo:");
    console.log("   ollama pull qwen2.5-coder:7b");
    console.log("   ollama pull llama3.1");
    process.exit(0);
  }

  console.log("\n📦 Modelos locales detectados en Ollama:");
  models.forEach((m) => {
    const sizeGB = (m.size / (1024 * 1024 * 1024)).toFixed(2);
    console.log(`  - ${m.name} (${sizeGB} GB)`);
  });

  // Elegir modelo: usar el argumento si existe, si no el primero disponible
  let modelName = process.argv[2];
  if (!modelName) {
    modelName = models[0].name;
    console.log(`\n👉 No especificaste un modelo. Usando el primero disponible: "${modelName}"`);
  } else {
    const existe = models.some((m) => m.name === modelName || m.name.startsWith(modelName));
    if (!existe) {
      console.warn(`\n⚠️  El modelo "${modelName}" podría no estar descargado. Intentando conectar igual...`);
    } else {
      console.log(`\n👉 Usando modelo especificado: "${modelName}"`);
    }
  }

  const prompt = "Hola local LLM. Cuéntame en una sola frase de qué manera puedes ayudarme a desarrollar y testear mi aplicación CondoSync localmente.";
  console.log(`\n💬 Enviando prompt de prueba a "${modelName}":`);
  console.log(`   "${prompt}"`);
  console.log("\n🤖 Generando respuesta (espera un momento)...");

  try {
    const startTime = Date.now();
    const chatRes = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelName,
        messages: [
          {
            role: "system",
            content: "Eres un asistente de inteligencia artificial integrado localmente en el entorno de desarrollo de CondoSync."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        stream: false
      })
    });

    if (!chatRes.ok) {
      throw new Error(`Error en chat: ${chatRes.statusText} (${chatRes.status})`);
    }

    const chatData = (await chatRes.json()) as { message: { content: string } };
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log("\n=== RESPUESTA DEL MODELO ===");
    console.log(chatData.message.content.trim());
    console.log("============================");
    console.log(`⏱️  Tiempo de respuesta: ${duration}s`);
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error(`\n❌ Error al comunicarse con el modelo: ${errMsg}`);
  }
}

testOllama().catch((err) => {
  console.error("Error fatal en el script:", err);
  process.exit(1);
});
