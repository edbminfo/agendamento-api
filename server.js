const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const { eachDayOfInterval, isSaturday, isSunday, format } = require('date-fns');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const sequelize = new Sequelize(
    process.env.DB_NAME || 'agenda',
    process.env.DB_USER || 'postgres',
    process.env.DB_PASS || '0c2883a4c8ddd231d298da3708d93a8e',
    {
        host: process.env.DB_HOST || '5.161.191.41',
        port: process.env.DB_PORT || 5454,
        dialect: 'postgres',
        logging: false,
        dialectOptions: { connectTimeout: 60000 }
    }
);

// Modelo de Agendamentos
const Agendamento = sequelize.define('Agendamento', {
    data: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
    tipo_dia: { type: DataTypes.STRING },
    coluna_1: { type: DataTypes.STRING, defaultValue: '' },
    coluna_2: { type: DataTypes.STRING, defaultValue: '' },
    tecnico:  { type: DataTypes.STRING, defaultValue: '' },
    coluna_domingo: { type: DataTypes.STRING, defaultValue: '' }
});

// NOVO: Modelo de Técnicos no Banco
const Tecnico = sequelize.define('Tecnico', {
    nome: { type: DataTypes.STRING, allowNull: false, unique: true }
});


// ROTA RESTAURADA: Consulta par de final de semana (Sábado + Domingo)
app.get('/api/agendamento/par/:data', async (req, res) => {
    const { data } = req.params;
    try {
        const { parseISO, isSaturday, isSunday, format, addDays, subDays } = require('date-fns');
        const dataRef = parseISO(data);
        let dataSabado, dataDomingo;

        // Identifica o par de datas (Sábado e Domingo)
        if (isSaturday(dataRef)) {
            dataSabado = format(dataRef, 'yyyy-MM-dd');
            dataDomingo = format(addDays(dataRef, 1), 'yyyy-MM-dd');
        } else if (isSunday(dataRef)) {
            dataDomingo = format(dataRef, 'yyyy-MM-dd');
            dataSabado = format(subDays(dataRef, 1), 'yyyy-MM-dd');
        } else {
            return res.status(400).json({ erro: 'A data informada não é um final de semana.' });
        }

        // Busca no Postgres
        const agendamentos = await Agendamento.findAll({
            where: { data: [dataSabado, dataDomingo] },
            order: [['data', 'ASC']]
        });

        const sabadoObj = agendamentos.find(a => a.tipo_dia === 'Sabado') || null;
        const domingoObj = agendamentos.find(a => a.tipo_dia === 'Domingo') || null;

        res.json({
            info: "Par de Final de Semana",
            datas_solicitadas: { sabado: dataSabado, domingo: dataDomingo },
            sabado: sabadoObj,
            domingo: domingoObj
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ROTA DE BACKUP: O Front já lê tudo, então só precisamos da rota de RESTAURAÇÃO
app.post('/api/sistema/restaurar', async (req, res) => {
    const { agendamentos, tecnicos } = req.body;
    try {
        // 1. Limpa as tabelas atuais para evitar conflitos de ID ou Data
        await Agendamento.destroy({ where: {}, truncate: true });
        await Tecnico.destroy({ where: {}, truncate: true });

        // 2. Restaura os Técnicos
        if (tecnicos && tecnicos.length > 0) {
            await Tecnico.bulkCreate(tecnicos);
        }

        // 3. Restaura os Agendamentos
        if (agendamentos && agendamentos.length > 0) {
            await Agendamento.bulkCreate(agendamentos);
        }

        res.json({ msg: "Backup restaurado com sucesso!" });
    } catch (e) {
        res.status(500).json({ error: "Erro ao restaurar: " + e.message });
    }
});

// ... (resto do código)


// NOVA ROTA: Salvar múltiplos agendamentos de uma vez
app.post('/api/agendamentos/bulk-update', async (req, res) => {
    const { alteracoes } = req.body; // Array de { id, campo, valor }
    try {
        for (const alt of alteracoes) {
            await Agendamento.update(
                { [alt.campo]: alt.valor },
                { where: { id: alt.id } }
            );
        }
        res.json({ msg: "Todas as alterações foram salvas com sucesso!" });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ... (resto do código do server.js)


app.post('/login', (req, res) => {
    const { senha } = req.body;
    // Pega as senhas do Docker Compose ou usa os padrões antigos
    const ADMIN_PASS = process.env.ADMIN_PASSWORD || "admin123";
    const VIEW_PASS = process.env.VIEW_PASSWORD || "view123";

    if (senha === ADMIN_PASS) return res.json({ auth: true, role: 'admin' });
    if (senha === VIEW_PASS) return res.json({ auth: true, role: 'viewer' });
    return res.status(401).json({ auth: false, msg: 'Senha incorreta' });
});

// --- ROTAS DE TÉCNICOS ---
app.get('/api/tecnicos', async (req, res) => {
    const lista = await Tecnico.findAll({ order: [['nome', 'ASC']] });
    res.json(lista);
});

app.post('/api/tecnicos', async (req, res) => {
    try {
        const novo = await Tecnico.create(req.body);
        res.json(novo);
    } catch (e) { res.status(400).json({ error: "Técnico já existe" }); }
});

app.delete('/api/tecnicos/:id', async (req, res) => {
    await Tecnico.destroy({ where: { id: req.params.id } });
    res.json({ msg: "Removido" });
});

// --- ROTAS DE AGENDAMENTOS ---
app.get('/api/agendamentos', async (req, res) => {
    const todos = await Agendamento.findAll({ order: [['data', 'ASC']] });
    res.json(todos);
});

app.put('/api/agendamento/:id', async (req, res) => {
    await Agendamento.update(req.body, { where: { id: req.params.id } });
    res.json({ msg: 'OK' });
});

app.post('/gerar-datas/:ano', async (req, res) => {
    const ano = parseInt(req.params.ano);
    const dias = eachDayOfInterval({ start: new Date(ano, 0, 1), end: new Date(ano, 11, 31) });
    const fds = dias.filter(d => isSaturday(d) || isSunday(d));
    for (const d of fds) {
        await Agendamento.findOrCreate({
            where: { data: format(d, 'yyyy-MM-dd') },
            defaults: { tipo_dia: isSaturday(d) ? 'Sabado' : 'Domingo' }
        });
    }
    res.json({ msg: "OK" });
});

app.listen(3000, async () => {
    await sequelize.sync();
    console.log('Servidor Online na porta 3000');
});