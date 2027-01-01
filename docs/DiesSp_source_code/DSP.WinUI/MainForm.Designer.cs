using System.Windows.Forms;

namespace DSP.WinUI
{
    partial class MainForm
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        #region Windows Form Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(MainForm));
      this.statusStrip = new System.Windows.Forms.StatusStrip();
      this.btWorkConfig = new System.Windows.Forms.ToolStripButton();
      this.btCalculation = new System.Windows.Forms.ToolStripButton();
      this.btDspConfig = new System.Windows.Forms.ToolStripButton();
      this.toolStripSeparator1 = new System.Windows.Forms.ToolStripSeparator();
      this.toolStrip = new System.Windows.Forms.ToolStrip();
      this.toolStrip.SuspendLayout();
      this.SuspendLayout();
      // 
      // statusStrip
      // 
      this.statusStrip.Location = new System.Drawing.Point(0, 418);
      this.statusStrip.Name = "statusStrip";
      this.statusStrip.Size = new System.Drawing.Size(722, 22);
      this.statusStrip.TabIndex = 1;
      this.statusStrip.Text = "statusStrip1";
      // 
      // btWorkConfig
      // 
      this.btWorkConfig.Image = ((System.Drawing.Image)(resources.GetObject("btWorkConfig.Image")));
      this.btWorkConfig.ImageTransparentColor = System.Drawing.Color.Magenta;
      this.btWorkConfig.Name = "btWorkConfig";
      this.btWorkConfig.Size = new System.Drawing.Size(94, 32);
      this.btWorkConfig.Text = "Акустики";
      this.btWorkConfig.ToolTipText = "Акустики (F1)";
      // 
      // btCalculation
      // 
      this.btCalculation.Image = ((System.Drawing.Image)(resources.GetObject("btCalculation.Image")));
      this.btCalculation.ImageTransparentColor = System.Drawing.Color.White;
      this.btCalculation.Name = "btCalculation";
      this.btCalculation.Size = new System.Drawing.Size(89, 32);
      this.btCalculation.Text = "Расчеты";
      this.btCalculation.ToolTipText = "Расчеты (F2)";
      // 
      // btDspConfig
      // 
      this.btDspConfig.Image = ((System.Drawing.Image)(resources.GetObject("btDspConfig.Image")));
      this.btDspConfig.ImageTransparentColor = System.Drawing.Color.Magenta;
      this.btDspConfig.Name = "btDspConfig";
      this.btDspConfig.Size = new System.Drawing.Size(118, 32);
      this.btDspConfig.Text = "Обработчики";
      this.btDspConfig.ToolTipText = "Обработчики (F3)";
      // 
      // toolStripSeparator1
      // 
      this.toolStripSeparator1.Name = "toolStripSeparator1";
      this.toolStripSeparator1.Size = new System.Drawing.Size(6, 35);
      // 
      // toolStrip
      // 
      this.toolStrip.AutoSize = false;
      this.toolStrip.GripStyle = System.Windows.Forms.ToolStripGripStyle.Hidden;
      this.toolStrip.ImageScalingSize = new System.Drawing.Size(32, 32);
      this.toolStrip.Items.AddRange(new System.Windows.Forms.ToolStripItem[] {
            this.btWorkConfig,
            this.btCalculation,
            this.btDspConfig,
            this.toolStripSeparator1});
      this.toolStrip.LayoutStyle = System.Windows.Forms.ToolStripLayoutStyle.HorizontalStackWithOverflow;
      this.toolStrip.Location = new System.Drawing.Point(0, 0);
      this.toolStrip.Name = "toolStrip";
      this.toolStrip.Size = new System.Drawing.Size(722, 35);
      this.toolStrip.TabIndex = 0;
      this.toolStrip.TabStop = true;
      // 
      // MainForm
      // 
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.None;
      this.BackgroundImage = ((System.Drawing.Image)(resources.GetObject("$this.BackgroundImage")));
      this.ClientSize = new System.Drawing.Size(722, 440);
      this.Controls.Add(this.toolStrip);
      this.Controls.Add(this.statusStrip);
      this.DoubleBuffered = true;
      this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
      this.IsMdiContainer = true;
      this.KeyPreview = true;
      this.Name = "MainForm";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
      this.Text = "DiesSP - Система обработки сигналов ДИЭС";
      this.WindowState = System.Windows.Forms.FormWindowState.Maximized;
      this.toolStrip.ResumeLayout(false);
      this.toolStrip.PerformLayout();
      this.ResumeLayout(false);
      this.PerformLayout();

        }

        #endregion`1

        private StatusStrip statusStrip;
        private ToolStripButton btWorkConfig;
        private ToolStripButton btCalculation;
        private ToolStripButton btDspConfig;
        private ToolStripSeparator toolStripSeparator1;
        private ToolStrip toolStrip;
    }
}

