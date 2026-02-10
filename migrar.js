const express = require('express');
const { Sequelize, DataTypes, Op } = require('sequelize');
const { eachDayOfInterval, isSaturday, isSunday, format, parseISO, addDays, subDays } = require('date-fns');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// CREDENCIAIS DO POSTGRESQL
const sequelize = new Sequelize('agenda', 'postgres', '0c2883a4c8ddd231d298da3708d93a8e', {
    host: '5.161.191.41',
    port: 5454,
    dialect: 'postgres',
    logging: false,
    dialectOptions: { connectTimeout: 60000 }
});

const Agendamento = sequelize.define('Agendamento', {
    data: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
    tipo_dia: { type: DataTypes.STRING },
    coluna_1: { type: DataTypes.STRING, defaultValue: '' },       
    coluna_2: { type: DataTypes.STRING, defaultValue: '' },       
    tecnico:  { type: DataTypes.STRING, defaultValue: '' },       
    coluna_domingo: { type: DataTypes.STRING, defaultValue: '' }  
});

// LOGIN
app.post('/login', (req, res) => {
    const { senha } = req.body;
    if (senha === "admin123") return res.json({ auth: true, role: 'admin' });
    if (senha === "view123") return res.json({ auth: true, role: 'viewer' });
    return res.status(401).json({ auth: false, msg: 'Senha incorreta' });
});

// LISTAGEM COM PAGINAÇÃO DE 50
app.get('/api/agendamentos', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 50;
        const offset = (page - 1) * limit;

        const { count, rows } = await Agendamento.findAndCountAll({
            order: [['data', 'ASC']],
            limit: limit,
            offset: offset
        });

        res.json({
            agendamentos: rows,
            totalItens: count,
            totalPages: Math.ceil(count / limit),
            currentPage: page
        });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/agendamento/:id', async (req, res) => {
    try {
        await Agendamento.update(req.body, { where: { id: req.params.id } });
        res.json({ msg: 'OK' });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/gerar-datas/:ano', async (req, res) => {
    const ano = parseInt(req.params.ano);
    try {
        const dias = eachDayOfInterval({ start: new Date(ano, 0, 1), end: new Date(ano, 11, 31) });
        const fds = dias.filter(d => isSaturday(d) || isSunday(d));
        for (const d of fds) {
            await Agendamento.findOrCreate({
                where: { data: format(d, 'yyyy-MM-dd') },
                defaults: { tipo_dia: isSaturday(d) ? 'Sabado' : 'Domingo' }
            });
        }
        res.json({ msg: "Datas geradas" });
    } catch (e) { res.status(500).json({ error: e.message }); }
});

app.listen(3000, async () => {
    await sequelize.sync({ alter: true });
    console.log('SERVIDOR EM 5.161.191.41:5454 (Porta Local 3000)');
});