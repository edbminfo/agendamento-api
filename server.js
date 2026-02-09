const express = require('express');
const { Sequelize, DataTypes, Op } = require('sequelize');
const { eachDayOfInterval, isSaturday, isSunday, format, parseISO, addDays, subDays } = require('date-fns');
const cors = require('cors');
const path = require('path');

const app = express();

app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// SENHAS
const SENHA_ADMIN = process.env.SENHA_ADMIN || "admin123";
const SENHA_VIEW = process.env.SENHA_VIEW || "view123";

// BANCO DE DADOS
const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: './data/database.sqlite', // Garanta que a pasta 'data' existe
    logging: false
});

// --- ROTA: BUSCAR PAR (SÁBADO E DOMINGO) ---
app.get('/api/agendamento/par/:data', async (req, res) => {
    const { data } = req.params; // Ex: 2026-01-24
    
    try {
        const dataRef = parseISO(data);
        let dataSabado = '';
        let dataDomingo = '';

        // 1. Descobre quem é o Sábado e quem é o Domingo do par
        if (isSaturday(dataRef)) {
            dataSabado = format(dataRef, 'yyyy-MM-dd');
            dataDomingo = format(addDays(dataRef, 1), 'yyyy-MM-dd');
        } else if (isSunday(dataRef)) {
            dataDomingo = format(dataRef, 'yyyy-MM-dd');
            dataSabado = format(subDays(dataRef, 1), 'yyyy-MM-dd');
        } else {
            return res.status(400).json({ erro: 'A data informada não é final de semana.' });
        }

        // 2. Busca as duas datas no banco
        const agendamentos = await Agendamento.findAll({
            where: { data: [dataSabado, dataDomingo] },
            order: [['data', 'ASC']]
        });

        const sabadoObj = agendamentos.find(a => a.tipo_dia === 'Sabado') || null;
        const domingoObj = agendamentos.find(a => a.tipo_dia === 'Domingo') || null;

        // 3. Retorna o JSON com a Nova Estrutura
        res.json({
            info: "Par de Final de Semana",
            datas_solicitadas: { sabado: dataSabado, domingo: dataDomingo },
            
            // Objeto do Sábado (Com as 3 colunas de sábado)
            sabado: sabadoObj ? {
                id: sabadoObj.id,
                data: sabadoObj.data,
                coluna_1: sabadoObj.coluna_1, // 9h-18h
                coluna_2: sabadoObj.coluna_2, // 8h-13h (A)
                tecnico: sabadoObj.tecnico    // 8h-13h (B) - Antigo campo 'tecnico'
            } : "Não agendado",

            // Objeto do Domingo (Com a nova coluna exclusiva)
            domingo: domingoObj ? {
                id: domingoObj.id,
                data: domingoObj.data,
                tecnico_domingo: domingoObj.coluna_domingo // Nova coluna
            } : "Não agendado"
        });

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

const Agendamento = sequelize.define('Agendamento', {
    data: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
    tipo_dia: { type: DataTypes.STRING },
    
    // --- ESTRUTURA NOVA (4 COLUNAS) ---
    coluna_1: { type: DataTypes.STRING, defaultValue: '' },       // Sábado (9h-18h)
    coluna_2: { type: DataTypes.STRING, defaultValue: '' },       // Sábado (8h-13h A)
    tecnico:  { type: DataTypes.STRING, defaultValue: '' },       // Sábado (8h-13h B) -> Antigo 'tecnico' agora é o 3º do sábado
    coluna_domingo: { type: DataTypes.STRING, defaultValue: '' }  // Domingo (Novo)
});

// --- ROTAS ---

app.post('/login', (req, res) => {
    const { senha } = req.body;
    if (senha === SENHA_ADMIN) return res.json({ auth: true, role: 'admin' });
    if (senha === SENHA_VIEW) return res.json({ auth: true, role: 'viewer' });
    return res.status(401).json({ auth: false, msg: 'Senha incorreta' });
});

app.post('/gerar-datas/:ano', async (req, res) => {
    const ano = parseInt(req.params.ano);
    try {
        const dias = eachDayOfInterval({ start: new Date(ano, 0, 1), end: new Date(ano, 11, 31) });
        const fds = dias.filter(d => isSaturday(d) || isSunday(d));
        let criados = 0;
        for (const d of fds) {
            const [_, created] = await Agendamento.findOrCreate({
                where: { data: format(d, 'yyyy-MM-dd') },
                defaults: { tipo_dia: isSaturday(d) ? 'Sabado' : 'Domingo' }
            });
            if(created) criados++;
        }
        res.json({ mensagem: `${criados} datas geradas.` });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/agendamentos', async (req, res) => {
    const lista = await Agendamento.findAll({ order: [['data', 'ASC']] });
    res.json(lista);
});

app.put('/api/agendamento/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await Agendamento.update(req.body, { where: { id } });
        res.json({ msg: 'OK' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.listen(3000, async () => {
    await sequelize.sync({ alter: true }); // 'alter: true' cria a nova coluna automaticamente
    console.log('SERVIDOR ONLINE: http://localhost:3000');
});