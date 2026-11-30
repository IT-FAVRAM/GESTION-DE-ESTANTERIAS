using Wms.Compartido;

namespace Wms.Servidor.Datos;

/// <summary>Avisos al carretillero.</summary>
public interface IRecogidas
{
    Task<IReadOnlyList<Recogida>> Abiertas();
    Task Crear(PeticionRecogida peticion, Autor autor);

    /// <summary>Devuelve false si la solicitud no existe.</summary>
    Task<bool> Cambiar(int id, string estado, Autor autor);
}

public interface IAlertas
{
    Task<IReadOnlyList<Alerta>> Abiertas();

    /// <summary>Si ya hay una alerta abierta para ese artículo y orden, cambia su texto.</summary>
    Task Guardar(PeticionAlerta peticion, string cuenta);

    Task<bool> Resolver(int id, string cuenta);
}

public interface ISuministros
{
    Task<IReadOnlyList<Suministro>> De(string estanteria);
    Task<Suministro?> Uno(int id);
    Task Anadir(string estanteria, PeticionSuministro peticion, string cuenta);
    Task Quitar(int id);
}
