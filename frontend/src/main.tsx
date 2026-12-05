import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

class ErrorBoundary extends React.Component<{children:React.ReactNode},{error:string|null}> {
 state={error:null as string|null};
 static getDerivedStateFromError(error:unknown){return {error:error instanceof Error?error.message:String(error)}}
 componentDidCatch(error:Error,info:React.ErrorInfo){console.error('Walker UI rendering error',error,info.componentStack)}
 render(){if(this.state.error)return <main className="premium-recovery"><div className="premium-mark">W</div><h1>Não foi possível abrir esta tela</h1><p>Ocorreu uma falha na interface. Seus arquivos e conversas não foram apagados.</p><pre role="alert">{this.state.error}</pre><button className="btn-primary" onClick={()=>window.location.reload()}>Recarregar interface</button></main>;return this.props.children}
}
const root=document.getElementById('root');
if(root)ReactDOM.createRoot(root).render(<React.StrictMode><ErrorBoundary><App/></ErrorBoundary></React.StrictMode>);
