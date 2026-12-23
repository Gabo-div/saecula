import LoginForm from '@/components/LoginForm'

export default function AdminLoginPage() {
  return (
    <LoginForm
      title="Saecula Admin"
      subtitle="Acceso restringido al panel de administración"
      home="/admin/grafo"
      adminOnly
    />
  )
}
