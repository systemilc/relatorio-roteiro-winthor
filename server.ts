import express, { Request, Response } from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 3004;
const JWT_SECRET = process.env.JWT_SECRET || 'seu-segredo-muito-seguro-change-me';

// Middleware
app.use(cors());
app.use(express.json());

// Inicializar banco de dados
const dbPath = path.join(process.cwd(), 'users.db');
const db = new Database(dbPath);

// Criar tabela de usuários se não existir
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    isAdmin INTEGER DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )
`);

// Tipos
interface User {
  id: string;
  username: string;
  isAdmin: number;
  createdAt: string;
  updatedAt: string;
}

interface AuthRequest extends Request {
  userId?: string;
  isAdmin?: number;
}

// Middleware de autenticação
const authenticateToken = (req: AuthRequest, res: Response, next: Function) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Token não fornecido' });
  }

  jwt.verify(token, JWT_SECRET, (err: any, decoded: any) => {
    if (err) {
      return res.status(403).json({ error: 'Token inválido' });
    }
    req.userId = decoded.id;
    req.isAdmin = decoded.isAdmin;
    next();
  });
};

// Middleware de admin
const adminOnly = (req: AuthRequest, res: Response, next: Function) => {
  if (!req.isAdmin) {
    return res.status(403).json({ error: 'Acesso negado. Apenas administradores podem acessar.' });
  }
  next();
};

// Rotas

// Login
app.post('/api/login', (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Usuário e senha são obrigatórios' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;

    if (!user) {
      return res.status(401).json({ error: 'Usuário ou senha inválidos' });
    }

    const isPasswordValid = bcrypt.compareSync(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Usuário ou senha inválidos' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, isAdmin: user.isAdmin },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        isAdmin: user.isAdmin === 1
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Validar token
app.get('/api/validate', authenticateToken, (req: AuthRequest, res: Response) => {
  try {
    const user = db.prepare('SELECT id, username, isAdmin FROM users WHERE id = ?').get(req.userId) as any;

    if (!user) {
      return res.status(401).json({ error: 'Usuário não encontrado' });
    }

    res.json({
      user: {
        id: user.id,
        username: user.username,
        isAdmin: user.isAdmin === 1
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Listar todos os usuários (apenas admin)
app.get('/api/users', authenticateToken, adminOnly, (req: AuthRequest, res: Response) => {
  try {
    const users = db.prepare('SELECT id, username, isAdmin, createdAt, updatedAt FROM users').all() as User[];
    res.json(users.map(u => ({ ...u, isAdmin: u.isAdmin === 1 })));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Criar novo usuário (apenas admin)
app.post('/api/users', authenticateToken, adminOnly, (req: Request, res: Response) => {
  try {
    const { username, password, isAdmin } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Usuário e senha são obrigatórios' });
    }

    // Verificar se usuário já existe
    const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existingUser) {
      return res.status(400).json({ error: 'Este usuário já existe' });
    }

    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO users (id, username, password, isAdmin, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, username, hashedPassword, isAdmin ? 1 : 0, now, now);

    const newUser = db.prepare('SELECT id, username, isAdmin FROM users WHERE id = ?').get(id) as any;

    res.status(201).json({
      id: newUser.id,
      username: newUser.username,
      isAdmin: newUser.isAdmin === 1
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Atualizar usuário (apenas admin)
app.put('/api/users/:id', authenticateToken, adminOnly, (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { username, isAdmin } = req.body;

    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    // Verificar se novo username já existe (em outro usuário)
    if (username) {
      const existingUser = db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(username, id);
      if (existingUser) {
        return res.status(400).json({ error: 'Este usuário já existe' });
      }
    }

    const updates: string[] = [];
    const values: any[] = [];

    if (username) {
      updates.push('username = ?');
      values.push(username);
    }

    if (isAdmin !== undefined) {
      updates.push('isAdmin = ?');
      values.push(isAdmin ? 1 : 0);
    }

    updates.push('updatedAt = ?');
    values.push(new Date().toISOString());
    values.push(id);

    db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values);

    const updatedUser = db.prepare('SELECT id, username, isAdmin FROM users WHERE id = ?').get(id) as any;

    res.json({
      id: updatedUser.id,
      username: updatedUser.username,
      isAdmin: updatedUser.isAdmin === 1
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Mudar senha (apenas admin pode mudar de outros, usuário pode mudar sua própria senha)
app.put('/api/users/:id/password', authenticateToken, (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { password } = req.body;

    // Usuário pode mudar sua própria senha, ou admin pode mudar qualquer uma
    if (req.userId !== id && !req.isAdmin) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    if (!password) {
      return res.status(400).json({ error: 'Nova senha é obrigatória' });
    }

    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();

    db.prepare('UPDATE users SET password = ?, updatedAt = ? WHERE id = ?').run(hashedPassword, now, id);

    res.json({ message: 'Senha alterada com sucesso' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Deletar usuário (apenas admin)
app.delete('/api/users/:id', authenticateToken, adminOnly, (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    // Impedir deletar se é o único admin
    if (id !== (req as AuthRequest).userId) {
      const adminCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE isAdmin = 1').get() as any;
      const userIsAdmin = db.prepare('SELECT isAdmin FROM users WHERE id = ?').get(id) as any;
      
      if (userIsAdmin.isAdmin === 1 && adminCount.count <= 1) {
        return res.status(400).json({ error: 'Não é possível deletar o último administrador' });
      }
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(id);

    res.json({ message: 'Usuário deletado com sucesso' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  
  // Verificar se existe algum admin, se não, criar um padrão
  const adminCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE isAdmin = 1').get() as any;
  if (adminCount.count === 0) {
    const id = uuidv4();
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    const now = new Date().toISOString();
    
    db.prepare(`
      INSERT INTO users (id, username, password, isAdmin, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, 'admin', hashedPassword, 1, now, now);
    
    console.log('Usuário admin padrão criado:');
    console.log('  Usuário: admin');
    console.log('  Senha: admin123');
    console.log('  ⚠️  ALTERE ESTA SENHA ASSIM QUE POSSÍVEL!');
  }
});
