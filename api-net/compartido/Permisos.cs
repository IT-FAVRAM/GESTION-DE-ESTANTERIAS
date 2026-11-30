namespace Wms.Compartido;

/// <summary>Lo que un usuario puede hacer. Cada permiso sale de un grupo del Directorio Activo.</summary>
public static class Permisos
{
    public const string Lectura = "Lectura";
    public const string Operar = "Operar";
    public const string Carretillero = "Carretillero";
    public const string Calidad = "Calidad";
    public const string Administrar = "Administrar";

    /// <summary>Cuenta compartida de un kiosko: cada operación exige el número de operario.</summary>
    public const string Kiosko = "Kiosko";

    public static readonly string[] Todos = [Lectura, Operar, Carretillero, Calidad, Administrar, Kiosko];
}
