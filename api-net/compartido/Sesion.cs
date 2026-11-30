namespace Wms.Compartido;

/// <summary>Quién ha entrado, qué puede hacer y en qué secciones puede operar.</summary>
public record Sesion(string Cuenta, string[] Permisos, string[] Secciones)
{
    public static readonly Sesion Vacia = new("", [], []);

    public bool Puede(string permiso) => Permisos.Contains(permiso);

    public bool PuedeOperarEn(string seccionCodigo) => Secciones.Contains(seccionCodigo);

    public bool VeCostes => Puede(Compartido.Permisos.Calidad) || Puede(Compartido.Permisos.Administrar);

    public bool AtiendeRecogidas => Puede(Compartido.Permisos.Carretillero) || Puede(Compartido.Permisos.Administrar);
}
