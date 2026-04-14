# Data Analytics Engine

Motor de análise automática de dados a partir de arquivos Excel, com geração de diagnóstico e insights acionáveis.

---

## 📌 Sobre o projeto

O Data Analytics Engine é uma aplicação full-stack que recebe arquivos Excel e realiza automaticamente:

* Leitura e profiling dos dados
* Classificação de colunas (texto, numérico, datetime)
* Identificação de problemas de qualidade de dados
* Geração de insights automáticos
* Estatísticas descritivas
* Estruturação de diagnóstico para tomada de decisão

O objetivo é transformar dados brutos em informação útil sem necessidade de intervenção manual.

---

## 🚀 Principais funcionalidades

### 🔍 Análise automática de datasets

* Identificação de colunas numéricas, categóricas e datas
* Contagem de linhas, colunas e valores nulos
* Detecção de duplicidade
* Identificação de colunas vazias

---

### 🧠 Geração de insights inteligentes

O sistema aplica heurísticas para identificar padrões relevantes:

* Possíveis identificadores (chaves únicas)
* Baixa cardinalidade (dados concentrados)
* Colunas com alto volume de valores nulos
* Colunas completamente vazias
* Alertas para datasets pequenos (baixa confiabilidade estatística)

Cada insight vem acompanhado de recomendações práticas.

---

### 📊 Estatísticas automáticas

Para colunas numéricas:

* Mínimo
* Máximo
* Média
* Mediana

---

### 📋 Perfil completo das colunas

* Tipo inferido (TEXT, NUMERIC, DATETIME)
* Percentual de valores nulos
* Quantidade de valores únicos

---

### 🗂 Histórico de uploads

* Lista de arquivos processados
* Status (done / error)
* Visualização de análises anteriores

---

## 🧩 Arquitetura detalhada

O sistema segue uma arquitetura baseada em separação de responsabilidades entre camadas.

### Backend (Node.js)

Responsável por:

* Receber uploads de arquivos
* Orquestrar execução do script Python
* Persistir resultados no banco
* Expor API para o frontend

---

### Engine de análise (Python)

Responsável por:

* Processamento dos dados com pandas
* Profiling do dataset
* Geração de métricas e estatísticas
* Construção de insights heurísticos

Essa separação foi adotada para:

* aproveitar a eficiência do pandas para análise de dados
* manter o backend desacoplado da lógica analítica
* permitir evolução independente da engine

---

### Banco de dados (MySQL)

Estrutura principal:

* uploads → controle de arquivos enviados
* analyses → resultados da análise

Campos principais:

* métricas básicas (row_count, column_count, etc.)
* profile_json → estrutura flexível com detalhes do dataset

A escolha de JSON permite:

* evolução do modelo sem migrations constantes
* armazenamento de dados semi-estruturados

---

## ⚙️ Pipeline de processamento

Fluxo completo:

1. Upload do arquivo Excel pelo frontend
2. Backend recebe e armazena metadata
3. Backend executa script Python via child process
4. Python realiza:

   * leitura do arquivo
   * profiling
   * geração de insights
5. Resultado é retornado em JSON
6. Backend persiste no banco
7. Frontend consome e renderiza

Esse pipeline foi projetado para ser:

* modular
* desacoplado
* extensível

---

## 🧠 Lógica de geração de insights

O sistema utiliza heurísticas baseadas em profiling para identificar padrões relevantes.

### Regras principais:

* **Identificadores**

  * Colunas com 100% de valores únicos
  * Tipo compatível (text ou datetime)
  * Ou nome compatível com ID (id, code, key, number, etc.)

* **Baixa cardinalidade**

  * Poucos valores únicos em relação ao volume total
  * Regras adaptativas para datasets pequenos

* **Nulos críticos**

  * Colunas com mais de 50% de valores nulos

* **Colunas vazias**

  * 100% de valores nulos

* **Dataset pequeno**

  * Menos de 20 linhas → insights com menor confiabilidade

As regras são:

* determinísticas
* interpretáveis
* facilmente extensíveis

---

## ⚖️ Decisões técnicas

### Uso de Python para análise

* Aproveita o ecossistema do pandas
* Maior produtividade para manipulação de dados

---

### Uso de JSON no banco

* Evita rigidez de schema
* Permite evolução contínua sem migrations frequentes

---

### Heurísticas em vez de Machine Learning

* Maior interpretabilidade
* Menor complexidade
* Mais previsibilidade

---

### Separação backend / engine

* Desacoplamento de responsabilidades
* Facilidade de manutenção
* Possibilidade futura de escalabilidade

---

## ⚠️ Trade-offs

* Execução síncrona do Python pode impactar performance em arquivos grandes
* Ausência de fila de processamento (job queue)
* Heurísticas limitadas comparadas a modelos avançados
* Não há versionamento de análises
* Dependência de arquivos estruturados

---

## 📈 Exemplos de insights gerados

* "Colunas com mais de 50% de valores nulos: Notes"
* "Possíveis identificadores: ARID"
* "Colunas com baixa cardinalidade: Customer, Currency, Status"
* "Dataset pequeno: insights podem não ser confiáveis"

---

## ⚙️ Tecnologias utilizadas

### Backend

* Node.js
* Express
* MySQL
* Python (pandas)

### Frontend

* React
* JavaScript
* HTML
* CSS

---

## ▶️ Como rodar o projeto

### Backend

```bash
cd backend
npm install
npm run dev
```

---

### Frontend

```bash
cd frontend
npm install
npm run dev
```

---

### Python

```bash
pip install pandas openpyxl
```

---

## 🚀 Próximos passos

* Classificação automática do tipo de dataset
* Data Quality Score
* Geração de gráficos automáticos
* Exportação de relatórios (PDF/HTML)
* Processamento assíncrono (fila)

---

## 👨‍💻 Autor

André Sellare
Transição para área de dados e desenvolvimento full stack, com foco na construção de produtos orientados a dados.

---

## 📌 Observação final

Este projeto foi desenvolvido com foco em aprendizado prático e construção de portfólio, mas já apresenta arquitetura, organização e funcionalidades compatíveis com aplicações reais de mercado.
