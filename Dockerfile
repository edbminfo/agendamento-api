FROM node:18

WORKDIR /app

# Instala dependências primeiro (otimiza cache do Docker)
COPY package*.json ./
RUN npm install

# Copia o restante dos arquivos
COPY . .

# Expõe a porta que o server.js usa
EXPOSE 3000

CMD ["node", "server.js"]