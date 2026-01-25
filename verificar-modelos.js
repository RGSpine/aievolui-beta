const fs = require('fs');
const path = require('path');

// Função para ler a chave do .env ou .env.local
function getApiKey() {
  // Tenta .env primeiro, depois .env.local como fallback
  const envFiles = ['.env', '.env.local'];
  
  for (const envFile of envFiles) {
    try {
      const envPath = path.join(__dirname, envFile);
      if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf8');
        const match = envContent.match(/GEMINI_API_KEY=(.+)/);
        if (match && match[1]) {
          console.log(`📁 Lendo chave de ${envFile}`);
          return match[1].trim();
        }
      }
    } catch (error) {
      console.error(`Erro ao ler ${envFile}:`, error.message);
    }
  }
  
  // Fallback para variável de ambiente
  return process.env.GEMINI_API_KEY || '';
}

async function verificarModelos() {
  const apiKey = getApiKey();
  
  if (!apiKey) {
    console.error('❌ Erro: Chave de API não encontrada!');
    console.log('Verifique se o arquivo .env existe e contém GEMINI_API_KEY=...');
    process.exit(1);
  }

  console.log('🔑 Chave de API encontrada');
  console.log('📡 Consultando modelos disponíveis...\n');

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Erro na requisição:', response.status, response.statusText);
      console.error('Resposta:', errorText);
      process.exit(1);
    }

    const data = await response.json();
    
    if (!data.models || !Array.isArray(data.models)) {
      console.error('❌ Resposta inesperada da API');
      console.log('Resposta completa:', JSON.stringify(data, null, 2));
      process.exit(1);
    }

    console.log(`✅ Total de modelos encontrados: ${data.models.length}\n`);
    
    // Filtrar modelos com 'flash' ou 'pro' no nome
    const modelosFiltrados = data.models.filter(model => {
      const name = model.name?.toLowerCase() || '';
      return name.includes('flash') || name.includes('pro');
    });

    if (modelosFiltrados.length === 0) {
      console.log('⚠️  Nenhum modelo com "flash" ou "pro" encontrado.\n');
      console.log('Modelos disponíveis (primeiros 10):');
      data.models.slice(0, 10).forEach(model => {
        console.log(`  - ${model.name}`);
      });
      return;
    }

    console.log(`📋 Modelos com "flash" ou "pro" (${modelosFiltrados.length}):\n`);
    
    modelosFiltrados.forEach((model, index) => {
      console.log(`${index + 1}. ${model.name}`);
      if (model.displayName) {
        console.log(`   Display Name: ${model.displayName}`);
      }
      if (model.description) {
        console.log(`   Descrição: ${model.description}`);
      }
      console.log('');
    });

    console.log('\n💡 Use o "name" exato no código, por exemplo:');
    if (modelosFiltrados.length > 0) {
      const primeiroModelo = modelosFiltrados[0].name;
      console.log(`   model: "${primeiroModelo.split('/').pop()}"`);
      console.log(`   ou`);
      console.log(`   model: "${primeiroModelo}"`);
    }

  } catch (error) {
    console.error('❌ Erro ao consultar API:', error.message);
    if (error.cause) {
      console.error('Causa:', error.cause);
    }
    process.exit(1);
  }
}

// Executar
verificarModelos();

