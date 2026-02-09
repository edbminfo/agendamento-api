FROM node:18-alpine
WORKDIR /app

COPY package*.json ./
RUN npm install --production

# Copia TODOS os arquivos do projeto para dentro da imagem
COPY . .

# Cria pasta para o banco de dados (volume persistente)
RUN mkdir -p data

EXPOSE 3000
CMD ["node", "server.js"]