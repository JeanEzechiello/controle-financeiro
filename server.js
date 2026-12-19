require('dotenv').config()
const express = require('express')
const Database = require('better-sqlite3')
const db = new Database('financeiro.db')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')

db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios(
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    email TEXT NOT NULL UNIQUE,
    senha TEXT NOT NULL
    )
    `)

db.exec(`
    CREATE TABLE IF NOT EXISTS transacoes(
    id INTEGER PRIMARY KEY AUTOINCREMENT,   
    descricao TEXT NOT NULL,
    valor REAL NOT NULL,
    tipo TEXT NOT NULL,
    usuario_id INTEGER NOT NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    )
    `)

const app = express()
const port = 3000

app.use(express.json())

function validarTransacao(descricao, valor, tipo){

    if(!descricao || !valor || !tipo ) {
        return 'descricao, valor e tipo são obrigatórios';
    }

    if(tipo !== 'receita' && tipo !== 'despesa'){
        return 'tipo deve ser receita ou despesa!';
        
    }

    if(valor <= 0 || typeof valor !== 'number'){
        return 'Valor deve ser um número maior que 0';
    }

    return null;
}

function autenticar(req, res, next){
    const cabecalho = req.headers.authorization
    if(!cabecalho){
        return res.status(401).json({ erro: 'Token obrigatório'})
    }

    const token = cabecalho.split(' ')[1]

    try{

        const dados = jwt.verify(token, process.env.JWT_SECRET)
        req.usuarioId = dados.id
        next()

    }catch(erro){
        return res.status(401).json({ erro: 'Token inválido ou expirado'})
    }
}

app.get('/', (req, res) => {
    res.send('Olá controle financeiro!')
})

app.get('/transacoes', autenticar, (req, res) => {
    const lista = db.prepare('SELECT * FROM transacoes WHERE usuario_id = ?').all(req.usuarioId)
    res.json(lista)
})

app.get('/transacoes/:id', autenticar, (req, res) => {
    const id = Number(req.params.id)
    const transacao = db.prepare('SELECT * FROM transacoes WHERE id = ? AND usuario_id = ?').get(id, req.usuarioId)
    if(!transacao) {
        return res.status(404).json({erro: 'Transação não encontrada'})
    }
    res.json(transacao)
})
app.post ('/transacoes', autenticar, (req,res) => {
   
    const {descricao, valor, tipo} = req.body

    const erro = validarTransacao(descricao, valor, tipo)
    if(erro){
        return res.status(400).json({ erro })
    }

    const info = db.prepare('INSERT INTO transacoes (descricao, valor, tipo, usuario_id) VALUES (?, ?, ?, ?)').run(descricao, valor, tipo, req.usuarioId)
    const nova = {id: info.lastInsertRowid, descricao, valor, tipo}
    res.status(201).json(nova)
})

app.delete('/transacoes/:id', autenticar, (req,res) => {
    const id = Number(req.params.id)

    const info = db.prepare('DELETE FROM transacoes WHERE id = ? AND usuario_id = ?').run(id, req.usuarioId)

    if(info.changes === 0 ) {
        return res.status(404).json({erro: 'Transação não encontrada'})
    }
    res.status(204).send()
})

app.put('/transacoes/:id', autenticar, (req,res) => {
    const id = Number(req.params.id)
    const {descricao, valor, tipo} = req.body

    const erro = validarTransacao(descricao, valor, tipo)
    if(erro){
        return res.status(400).json({ erro })
    }
   
    const info = db.prepare('UPDATE transacoes SET descricao = ?, valor = ?, tipo = ? WHERE id = ?').run(descricao, valor, tipo, id)

    if(info.changes === 0) {
        return res.status(404).json({erro: 'Transação não encontrada'})
    }
    
     res.json({id, descricao, valor, tipo})
})

app.post('/cadastro', (req, res) => {

    const {email, senha} = req.body

    if(!email || !senha) {
        return res.status(400).json({erro: 'Email e senha obrigatórios.'})
    }
    const hash = bcrypt.hashSync(senha, 10)

    try{
        const info = db.prepare('INSERT INTO usuarios (email, senha) VALUES (?, ?)').run(email, hash)
        res.status(201).json({id: info.lastInsertRowid, email})

    } catch (erro) {
        return res.status(409).json({ erro: 'Email já cadastrado.'})
    }
})

app.post('/login', (req, res) => {
    const {email, senha} = req.body

    if(!email || !senha){
        return res.status(400).json({ erro: 'Email e senha obrigatórios!'})
    }

    const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email)

    if(!usuario){
        return res.status(401).json({ erro: 'Email ou senha inválidos'})
    }

    const senhaOk = bcrypt.compareSync(senha, usuario.senha)

    if(!senhaOk){
        return res.status(401).json({ erro: 'Email ou senha inválidos'})
    }

    const token = jwt.sign({id: usuario.id}, process.env.JWT_SECRET, {expiresIn: '1h'})
    res.json({token})
})

app.listen(port, () => {
    console.log('Servidor rodando')
})