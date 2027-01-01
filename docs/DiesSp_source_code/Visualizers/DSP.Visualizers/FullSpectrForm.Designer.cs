namespace DSP.Visualizers
{
  partial class FullSpectrForm
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(FullSpectrForm));
      this.panelSymmCursors = new System.Windows.Forms.Panel();
      this.btSymmCursors = new System.Windows.Forms.Button();
      this.panelMain.SuspendLayout();
      this.panelAcsSeriesList.SuspendLayout();
      this.panelMarkerPoints.SuspendLayout();
      this.panelSymmCursors.SuspendLayout();
      this.SuspendLayout();
      // 
      // labelTitle
      // 
      this.labelTitle.Size = new System.Drawing.Size(96, 15);
      this.labelTitle.Text = "Полный спектр";
      // 
      // chart
      // 
      // 
      // 
      // 
      this.chart.Aspect.Chart3DPercent = 0;
      this.chart.Aspect.Elevation = 360;
      this.chart.Aspect.ElevationFloat = 360D;
      this.chart.Aspect.Perspective = 0;
      this.chart.Aspect.Rotation = 360;
      this.chart.Aspect.RotationFloat = 360D;
      this.chart.Aspect.ZOffset = 0D;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Bottom.MaximumOffset = 5;
      this.chart.Axes.Bottom.MinimumOffset = 5;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Axes.Left.Labels.ValueFormat = "#,##0.#####";
      this.chart.Axes.Left.MaximumOffset = 5;
      this.chart.Axes.Left.MinimumOffset = 5;
      // 
      // 
      // 
      this.chart.Axes.Right.Visible = false;
      // 
      // 
      // 
      this.chart.Axes.Top.Visible = false;
      // 
      // 
      // 
      this.chart.Header.AdjustFrame = false;
      // 
      // 
      // 
      this.chart.Header.Brush.Visible = false;
      this.chart.Header.Lines = new string[] {
        ""};
      // 
      // 
      // 
      this.chart.Header.Pen.Visible = false;
      this.chart.Header.Transparent = false;
      this.chart.Header.Visible = false;
      // 
      // 
      // 
      this.chart.Legend.LegendStyle = Steema.TeeChart.LegendStyles.Series;
      // 
      // 
      // 
      this.chart.Legend.Shadow.Visible = false;
      // 
      // 
      // 
      this.chart.Legend.Symbol.Visible = false;
      this.chart.Legend.Visible = false;
      this.chart.Location = new System.Drawing.Point(0, 58);
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Panel.Bevel.Outer = Steema.TeeChart.Drawing.BevelStyles.None;
      // 
      // 
      // 
      this.chart.Panel.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(0)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))), ((int)(((byte)(240)))));
      this.chart.Panel.Brush.Solid = false;
      this.chart.Panel.MarginBottom = 10D;
      this.chart.Panel.MarginLeft = 10D;
      this.chart.Panel.MarginRight = 10D;
      this.chart.Panel.MarginTop = 10D;
      this.chart.Panel.MarginUnits = Steema.TeeChart.PanelMarginUnits.Pixels;
      // 
      // 
      // 
      this.chart.Panel.Pen.Visible = true;
      this.chart.Panel.Pen.Width = 0;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Panel.Shadow.Brush.Visible = false;
      this.chart.Size = new System.Drawing.Size(704, 144);
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Walls.Back.Brush.Color = System.Drawing.Color.FromArgb(((int)(((byte)(255)))), ((int)(((byte)(255)))), ((int)(((byte)(255)))));
      // 
      // 
      // 
      this.chart.Walls.Back.Pen.Visible = false;
      // 
      // 
      // 
      this.chart.Walls.Bottom.Visible = false;
      // 
      // 
      // 
      this.chart.Walls.Left.Visible = false;
      // 
      // 
      // 
      // 
      // 
      // 
      this.chart.Zoom.Brush.Visible = false;
      // 
      // 
      // 
      this.chart.Zoom.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      // 
      // cursorMouse
      // 
      // 
      // 
      // 
      this.cursorMouse.Pen.Color = System.Drawing.Color.Red;
      // 
      // chbSettings
      // 
      this.chbSettings.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.chbSettings.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.chbSettings.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.chbSettings, "Панель инструментов");
      // 
      // cursorFixed
      // 
      // 
      // 
      // 
      this.cursorFixed.Pen.Style = System.Drawing.Drawing2D.DashStyle.Dash;
      // 
      // imgColors
      // 
      this.imgColors.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgColors.ImageStream")));
      this.imgColors.Images.SetKeyName(0, "");
      this.imgColors.Images.SetKeyName(1, "");
      this.imgColors.Images.SetKeyName(2, "");
      this.imgColors.Images.SetKeyName(3, "");
      this.imgColors.Images.SetKeyName(4, "");
      // 
      // rbFillingColor
      // 
      this.rbFillingColor.FlatAppearance.BorderSize = 0;
      this.rbFillingColor.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbFillingColor.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbFillingColor.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbFillingColor, "Заливка цветом");
      // 
      // rbLookCascade
      // 
      this.rbLookCascade.FlatAppearance.BorderSize = 0;
      this.rbLookCascade.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbLookCascade.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbLookCascade.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbLookCascade, "Трехмерный вид");
      // 
      // rbMarkerBand1
      // 
      this.rbMarkerBand1.FlatAppearance.BorderSize = 0;
      this.rbMarkerBand1.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerBand1.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerBand1.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbMarkerBand1, "Полоса 1");
      // 
      // rbMarkerRow
      // 
      this.rbMarkerRow.FlatAppearance.BorderSize = 0;
      this.rbMarkerRow.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerRow.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerRow.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbMarkerRow, "Ряды");
      // 
      // rbMarkerBand2
      // 
      this.rbMarkerBand2.FlatAppearance.BorderSize = 0;
      this.rbMarkerBand2.FlatAppearance.CheckedBackColor = System.Drawing.SystemColors.MenuHighlight;
      this.rbMarkerBand2.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.rbMarkerBand2.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.toolTip.SetToolTip(this.rbMarkerBand2, "Полоса 2");
      // 
      // panelSymmCursors
      // 
      this.panelSymmCursors.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelSymmCursors.Controls.Add(this.btSymmCursors);
      this.panelSymmCursors.Location = new System.Drawing.Point(116, 27);
      this.panelSymmCursors.Margin = new System.Windows.Forms.Padding(0);
      this.panelSymmCursors.Name = "panelSymmCursors";
      this.panelSymmCursors.Size = new System.Drawing.Size(32, 29);
      this.panelSymmCursors.TabIndex = 6;
      // 
      // btSymmCursors
      // 
      this.btSymmCursors.FlatAppearance.BorderSize = 0;
      this.btSymmCursors.FlatAppearance.MouseDownBackColor = System.Drawing.SystemColors.HotTrack;
      this.btSymmCursors.FlatAppearance.MouseOverBackColor = System.Drawing.SystemColors.Highlight;
      this.btSymmCursors.FlatStyle = System.Windows.Forms.FlatStyle.Flat;
      this.btSymmCursors.Image = global::DSP.Visualizers.Properties.Resources.SymCursors;
      this.btSymmCursors.Location = new System.Drawing.Point(2, 1);
      this.btSymmCursors.Name = "btSymmCursors";
      this.btSymmCursors.Size = new System.Drawing.Size(25, 25);
      this.btSymmCursors.TabIndex = 0;
      this.toolTip.SetToolTip(this.btSymmCursors, "Симметричный курсор");
      this.btSymmCursors.UseVisualStyleBackColor = true;
      // 
      // FullSpectrForm
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.ClientSize = new System.Drawing.Size(704, 202);
      this.Name = "FullSpectrForm";
      this.Text = "Полный спектр";
      this.panelMain.ResumeLayout(false);
      this.panelMain.PerformLayout();
      this.panelAcsSeriesList.ResumeLayout(false);
      this.panelMarkerPoints.ResumeLayout(false);
      this.panelSymmCursors.ResumeLayout(false);
      this.ResumeLayout(false);

    }

    #endregion

    private System.Windows.Forms.Panel panelSymmCursors;
    private System.Windows.Forms.Button btSymmCursors;

  }
}